package asset_type

import "fmt"

type AssetType int

const (
	AssetTypeOther AssetType = iota
	AssetTypePbrMaterial
	AssetType3DModel
	AssetTypeHdri
)

var assetTypeSlugs = map[AssetType]string{
	AssetTypeOther:       "other",
	AssetTypePbrMaterial: "pbr-material",
	AssetType3DModel:     "3d-model",
	AssetTypeHdri:        "hdri",
}

func FromSlug(slug string) (AssetType, error) {
	for assetType, knownSlug := range assetTypeSlugs {
		if slug == knownSlug {
			return assetType, nil
		}
	}
	return AssetTypeOther, fmt.Errorf("unknown asset type slug: %s", slug)
}

func (a AssetType) ToSlug() (string, error) {
	if slug, ok := assetTypeSlugs[a]; ok {
		return slug, nil
	}
	return "", fmt.Errorf("unknown asset type: %d", a)
}
