<?php

use asset\AssetType;
use asset\ScrapedAssetStatus;
use asset\StoredAsset;
use asset\StoredAssetCollection;
use creator\Creator;
use creator\logic\CreatorLogicOpenHdri;
use fetch\FetchedWebItem;
use fetch\WebItemReference;
use PHPUnit\Framework\TestCase;

final class CreatorLogicOpenHdriTest extends TestCase
{
	public function testScrapesCardsAndSkipsExistingAndDuplicateUrls(): void
	{
		$listing = '<meta charset="utf-8">'
			. $this->card('existing', 'Existing')
			. $this->card('winter', 'Winter &amp; Snow')
			. $this->card('winter', 'Duplicate');
		$detail = '<nav><a href="/c/indoor">Indoor</a></nav>'
			. '<div><div>Categories:</div><div><a href="/c/outdoor">Outdoor</a></div></div>'
			. '<div><a href="/t/snow">snow</a><a href="/t/snow">snow</a></div>';
		$logic = new FakeOpenHdriLogic([
			'https://openhdri.org/' => $listing,
			'https://openhdri.org/h/winter' => $detail,
			'https://openhdri.org/api/image/winter.jpg?w=500&q=80&f=jpeg' => $this->image(),
		]);
		$existing = new StoredAssetCollection([new StoredAsset(
			id: 1, creatorGivenId: null, title: 'Existing',
			url: 'https://openhdri.org/h/existing', date: new DateTime(),
			type: AssetType::HDRI, creator: Creator::OPENHDRI,
		)]);

		$assets = $logic->scrapeAssets($existing);
		self::assertCount(1, $assets);
		self::assertSame('Winter & Snow', $assets[0]->title);
		self::assertSame('https://openhdri.org/h/winter', $assets[0]->url);
		self::assertSame(AssetType::HDRI, $assets[0]->type);
		self::assertSame(Creator::OPENHDRI, $assets[0]->creator);
		self::assertSame(ScrapedAssetStatus::NEWLY_FOUND, $assets[0]->status);
		self::assertSame(['Outdoor', 'snow'], $assets[0]->tags);
		self::assertInstanceOf(GdImage::class, $assets[0]->rawThumbnail);
	}

	public function testLimitsNewAssetsToFifteen(): void
	{
		$listing = '';
		$responses = [];
		for ($i = 0; $i < 16; $i++) {
			$listing .= $this->card("asset-$i", "Asset $i");
			$responses["https://openhdri.org/h/asset-$i"] = '<html></html>';
			$responses["https://openhdri.org/api/image/asset-$i.jpg?w=500&q=80&f=jpeg"] = $this->image();
		}
		$responses['https://openhdri.org/'] = $listing;
		$logic = new FakeOpenHdriLogic($responses);

		self::assertCount(15, $logic->scrapeAssets(new StoredAssetCollection()));
		self::assertNotContains('https://openhdri.org/h/asset-15', $logic->requestedUrls);
	}

	public function testFailsWhenListingCannotBeFetchedOrParsed(): void
	{
		$this->expectException(RuntimeException::class);
		(new FakeOpenHdriLogic(['https://openhdri.org/' => '<html></html>']))
			->scrapeAssets(new StoredAssetCollection());
	}

	public function testFailsWhenDetailsCannotBeFetched(): void
	{
		$this->expectException(RuntimeException::class);
		(new FakeOpenHdriLogic(['https://openhdri.org/' => $this->card('missing', 'Missing')]))
			->scrapeAssets(new StoredAssetCollection());
	}

	private function card(string $slug, string $title): string
	{
		return "<a href=\"/h/$slug\"><img src=\"/api/image/$slug.jpg?w=500&amp;q=80\"><span>$title</span></a>";
	}

	private function image(): string
	{
		return base64_decode('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==');
	}
}

class FakeOpenHdriLogic extends CreatorLogicOpenHdri
{
	public array $requestedUrls = [];

	public function __construct(private array $responses) {}

	protected function fetch(string $url): FetchedWebItem
	{
		$this->requestedUrls[] = $url;
		$content = $this->responses[$url] ?? null;
		return new FetchedWebItem(new WebItemReference($url), $content, $content === null ? null : 200, null);
	}
}