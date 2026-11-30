package asset

import "time"

type StoredAsset struct {
	Asset
	status                    StoredAssetStatus
	lastSuccessFullValidation time.Time
	clicks                    int
}
