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

var assetTypeDbKeys = map[AssetType]int{
	AssetTypeOther:       0,
	AssetTypePbrMaterial: 1,
	AssetType3DModel:     2,
	AssetTypeHdri:        3,
}

func FromDbKey(id int) (AssetType, error) {
	for assetType, knownId := range assetTypeDbKeys {
		if id == knownId {
			return assetType, nil
		}
	}
	return AssetTypeOther, fmt.Errorf("unknown asset type id: %d", id)
}

func (a AssetType) ToDbKey() (int, error) {
	if id, ok := assetTypeDbKeys[a]; ok {
		return id, nil
	}
	return -1, fmt.Errorf("unknown asset type: %d", a)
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
