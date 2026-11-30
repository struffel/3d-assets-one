package asset

type ScrapedAsset struct {
	Asset
	status         ScrapedAssetStatus
	thumbnailBytes []byte
}
