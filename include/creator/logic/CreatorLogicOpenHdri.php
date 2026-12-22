<?php

namespace creator\logic;

use asset\AssetType;
use asset\ScrapedAsset;
use asset\ScrapedAssetCollection;
use asset\ScrapedAssetStatus;
use asset\StoredAssetCollection;
use creator\Creator;
use creator\CreatorLogic;
use DOMElement;
use DOMXPath;
use fetch\FetchedWebItem;
use fetch\WebItemReference;
use RuntimeException;

class CreatorLogicOpenHdri extends CreatorLogic
{

	protected Creator $creator = Creator::OPENHDRI;
	protected int $maxAssetsPerRun = 15;

	private const BASE_URL = 'https://openhdri.org';

	public function scrapeAssets(StoredAssetCollection $existingAssets): ScrapedAssetCollection
	{
		$assets = new ScrapedAssetCollection();
		$document = $this->fetch(self::BASE_URL . '/')->parseAsDomDocument();
		if ($document === null) {
			throw new RuntimeException('Could not fetch OpenHDRI asset listing');
		}

		$xpath = new DOMXPath($document);
		$cards = $xpath->query('//a[starts-with(@href, "/h/")][img][span]');
		if ($cards === false || $cards->length === 0) {
			throw new RuntimeException('Could not find assets in OpenHDRI listing');
		}

		$seenUrls = [];
		foreach ($cards as $card) {
			if (!$card instanceof DOMElement) {
				continue;
			}
			$path = $card->getAttribute('href');
			// Only accept asset paths, not query strings or links to other hosts.
			if (!preg_match('~^/h/[a-zA-Z0-9-]+$~', $path)) {
				continue;
			}
			$url = self::BASE_URL . $path;
			if (isset($seenUrls[$url]) || $existingAssets->containsUrl($url)) {
				continue;
			}
			$seenUrls[$url] = true;
			if (count($assets) >= $this->maxAssetsPerRun) {
				break;
			}

			$titleNode = $card->getElementsByTagName('span')->item(0);
			$title = $titleNode instanceof DOMElement ? trim($titleNode->textContent) : '';
			$image = $card->getElementsByTagName('img')->item(0);
			$thumbnailUrl = $image instanceof DOMElement ? $image->getAttribute('src') : '';
			if ($title === '' || $thumbnailUrl === '') {
				continue;
			}
			if (str_starts_with($thumbnailUrl, '/')) {
				$thumbnailUrl = self::BASE_URL . $thumbnailUrl;
			}
			// The image API defaults to AVIF, which is not supported by every GD build.
			if (str_starts_with($thumbnailUrl, self::BASE_URL . '/api/image/')) {
				$thumbnailUrl = preg_replace('~([?&])f=[^&]*~', '$1f=jpeg', $thumbnailUrl, -1, $replacements) ?? $thumbnailUrl;
				if ($replacements === 0) {
					$thumbnailUrl .= (str_contains($thumbnailUrl, '?') ? '&' : '?') . 'f=jpeg';
				}
			}

			$detail = $this->fetch($url)->parseAsDomDocument();
			if ($detail === null) {
				throw new RuntimeException("Could not fetch OpenHDRI asset details from $url");
			}
			$detailXpath = new DOMXPath($detail);
			$tagNodes = $detailXpath->query('//a[starts-with(@href, "/t/")] | //div[div[normalize-space(.)="Categories:"]]//a[starts-with(@href, "/c/")]');
			$tags = [];
			if ($tagNodes !== false) {
				foreach ($tagNodes as $tagNode) {
					if (!$tagNode instanceof DOMElement) {
						continue;
					}
					$tag = trim($tagNode->textContent);
					if ($tag !== '') {
						$tags[] = $tag;
					}
				}
			}

			$assets[] = new ScrapedAsset(
				id: null,
				creatorGivenId: null,
				title: $title,
				url: $url,
				type: AssetType::HDRI,
				creator: $this->creator,
				status: ScrapedAssetStatus::NEWLY_FOUND,
				tags: array_values(array_unique($tags)),
				rawThumbnail: $this->fetch($thumbnailUrl)->parseAsGdImage(),
			);
		}

		return $assets;
	}

	protected function fetch(string $url): FetchedWebItem
	{
		return new WebItemReference($url)->fetch();
	}

}
