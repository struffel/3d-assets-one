package asset

type Asset struct {
	Id             int
	CreatorGivenId string
	Title          string
	Url            string
	Type           AssetType
	Creator        Creator
	Tags           []string
}
