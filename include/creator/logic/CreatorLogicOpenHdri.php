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
use log\Log;
use log\LogLevel;
use RuntimeException;

class CreatorLogicOpenHdri extends CreatorLogic
{

	protected Creator $creator = Creator::OPENHDRI;
	protected int $maxAssetsPerRun = 15;

	private const BASE_URL = 'https://openhdri.org';

	public function scrapeAssets(StoredAssetCollection $existingAssets): ScrapedAssetCollection
	{
		$assets = new ScrapedAssetCollection();

		// Fetch the main page and parse it as a DOM document.
		$document = new WebItemReference(self::BASE_URL)->fetch()->parseAsDomDocument();
		if ($document === null) {
			throw new RuntimeException('Could not generate document from OpenHDRI asset listing');
		}

		$xpath = new DOMXPath($document);

		// Extract the individual asset cards
		$cards = $xpath->query('//a[starts-with(@href, "/h/")][img][span]');
		if ($cards === false || $cards->length === 0) {
			throw new RuntimeException('Could not find asset cards in OpenHDRI asset listing');
		}

		$seenUrls = [];
		foreach ($cards as $card) {

			if (!$card instanceof DOMElement) {
				continue;
			}

			$path = $card->getAttribute('href');
			// Only accept asset paths (e.g., /h/asset-name)
			if (!preg_match('~^/h/[a-zA-Z0-9-]+$~', $path)) {
				continue;
			}

			// Construct full URL and check if it is already indexed
			$url = self::BASE_URL . $path;
			if (isset($seenUrls[$url]) || $existingAssets->containsUrl($url)) {
				continue;
			}
			$seenUrls[$url] = true;
			if (count($assets) >= $this->maxAssetsPerRun) {
				break;
			}

			// Extract metadata
			$titleNode = $card->getElementsByTagName('span')->item(0);
			$title = $titleNode instanceof DOMElement ? trim($titleNode->textContent) : '';
			$image = $card->getElementsByTagName('img')->item(0);
			$thumbnailUrl = $image instanceof DOMElement ? $image->getAttribute('src') : '';
			if ($title === '' || $thumbnailUrl === '') {
				Log::write("Skipping OpenHDRI asset at $url due to missing title or thumbnail", level: LogLevel::WARNING);
				continue;
			}
			if (str_starts_with($thumbnailUrl, '/')) {
				$thumbnailUrl = self::BASE_URL . $thumbnailUrl;
			}

			// The image API defaults to AVIF, which is not supported by every GD build.
			if (str_starts_with($thumbnailUrl, self::BASE_URL . '/api/image/')) {

				// Update the format parameter (f=) to request JPEG instead of AVIF
				$thumbnailUrl = preg_replace('~([?&])f=[^&]*~', '$1f=jpeg', $thumbnailUrl, -1, $replacements) ?? $thumbnailUrl;
				if ($replacements === 0) {
					$thumbnailUrl .= (str_contains($thumbnailUrl, '?') ? '&' : '?') . 'f=jpeg';
				}
			}

			// Fetch the asset detail page to extract tags
			$detail = new WebItemReference($url)->fetch()->parseAsDomDocument();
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
				rawThumbnail: new WebItemReference($thumbnailUrl)->fetch()->parseAsGdImage(),
			);
		}

		return $assets;
	}
}
