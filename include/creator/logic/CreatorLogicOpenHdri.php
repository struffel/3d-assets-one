<?php

namespace creator\logic;

use asset\AssetType;
use asset\ScrapedAsset;
use asset\ScrapedAssetCollection;
use asset\ScrapedAssetStatus;
use asset\StoredAssetCollection;
use creator\Creator;
use creator\CreatorLogic;
use fetch\WebItemReference;
use log\Log;
use log\LogLevel;
use RuntimeException;

class CreatorLogicOpenHdri extends CreatorLogic
{

	protected Creator $creator = Creator::OPENHDRI;
	protected int $maxAssetsPerRun = 15;

	private const BASE_URL = 'https://openhdri.org';
	private const API_URL = self::BASE_URL . '/api/private/hdri';

	public function scrapeAssets(StoredAssetCollection $existingAssets): ScrapedAssetCollection
	{
		$assets = new ScrapedAssetCollection();
		$response = new WebItemReference(self::API_URL)->fetch();

		// Decode objects as objects so an error object cannot be mistaken for an empty list.
		$items = json_decode($response->content ?? '');
		if (!is_array($items)) {
			throw new RuntimeException('Could not fetch or parse OpenHDRI API asset listing');
		}

		$seenUrls = [];
		foreach ($items as $index => $item) {
			if (count($assets) >= $this->maxAssetsPerRun) {
				break;
			}
			$issue = match (true) {
				!is_object($item) => 'entry is not an object',
				!isset($item->url) => 'url is missing or null',
				!is_string($item->url) => 'url is not a string',
				!preg_match('~^[a-zA-Z0-9-]+$~', $item->url) => 'url must contain only letters, digits, or hyphens',
				!isset($item->title) => 'title is missing or null',
				!is_string($item->title) => 'title is not a string',
				trim($item->title) === '' => 'title is empty',
				!isset($item->thumb) => 'thumb is missing or null',
				!is_string($item->thumb) => 'thumb is not a string',
				trim($item->thumb) === '' => 'thumb is empty',
				default => null,
			};
			if ($issue !== null) {
				Log::write("Skipping OpenHDRI API entry at index $index: $issue", level: LogLevel::WARNING);
				continue;
			}

			$url = self::BASE_URL . '/h/' . $item->url;
			if (isset($seenUrls[$url]) || $existingAssets->containsUrl($url)) {
				continue;
			}
			$seenUrls[$url] = true;

			$tags = [];
			foreach (is_array($item->tags ?? null) ? $item->tags : [] as $tag) {
				if (is_string($tag) && trim($tag) !== '') {
					$tags[] = trim($tag);
				}
			}
			foreach (is_array($item->categories ?? null) ? $item->categories : [] as $category) {
				if (is_object($category) && is_string($category->name ?? null) && trim($category->name) !== '') {
					$tags[] = trim($category->name);
				}
			}

			$thumbnailUrl = trim($item->thumb);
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

			$assets[] = new ScrapedAsset(
				id: null,
				creatorGivenId: null,
				title: trim($item->title),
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
