<?php

namespace asset;

use creator\Creator;
use creator\CreatorLicenseType;
use DateTime;
use database\Database;
use database\Query;
use log\Log;
use log\LogLevel;

class StoredAssetQuery
{

	// Exponent used in the popularity score formula. Higher values make the score decay faster over time.
	const EXPONENT = 1.40;

	/**
	 * @param list<int> $filterAssetId
	 * @param list<string> $filterTag
	 * @param list<Creator> $filterCreator
	 * @param list<AssetType> $filterType
	 */
	public function __construct(
		// Basics
		public int $offset = 0,						// ?offset
		public ?int $limit = NULL,						// ?limit
		public AssetSorting $sort = AssetSorting::LATEST,		// ?sort

		// Filters
		public array $filterAssetId = [],		// ?id, Allows filtering for specific asset ids.
		public array $filterTag = [],			// ?tags, Assets must have ALL tags in the array in order to be included.
		public array $filterCreator = [],		// ?creator, limits the search to certain creators.
		public array $filterType = [],			// ?type, defines which types of asset should be included. Empty array causes all types to be included.
		public ?StoredAssetStatus $filterStatus = StoredAssetStatus::ACTIVE,				// NULL => Any status
		public CreatorLicenseType $filterLicenseType = CreatorLicenseType::ANY_LICENSE

	) {}

	public static function assetCountTotal(): int
	{
		$result = Database::runQuery("SELECT COUNT(*) AS count FROM Asset");
		return intval($result->fetch()['count'] ?? 0);
	}

	/** @return array<int, int> */
	public static function assetCountByCreator(?int $lastNDays = null): array
	{
		$assetCountByCreator = [];
		$sql = "SELECT creatorId, COUNT(*) AS count FROM Asset";
		if ($lastNDays !== null) {
			$sql .= " WHERE date >= NOW() - INTERVAL $lastNDays DAY";
		}
		$sql .= " GROUP BY creatorId";
		$result = Database::runQuery($sql);
		while ($row = $result->fetch()) {
			$assetCountByCreator[$row['creatorId']] = $row['count'];
		}
		return $assetCountByCreator;
	}
	public function toHttpGet(bool $includeStatus = false): string
	{

		$enumToSlugConverter = function ($e) {
			return $e->slug();
		};

		$output = [];

		$output['q'] = implode(",", $this->filterTag);
		$output['offset'] = $this->offset;
		$output['limit'] = $this->limit;
		$output['sort'] = $this->sort->value;
		$output['id'] = $this->filterAssetId;
		$output['creator'] = array_map($enumToSlugConverter, $this->filterCreator);
		$output['type'] = array_map($enumToSlugConverter, $this->filterType);
		$output['license'] = $this->filterLicenseType->slug();

		if ($includeStatus) {
			$output['status'] = $this->filterStatus?->value;
		}

		return http_build_query($output);
	}

	/**
	 * Generates a new AssetQuery based on the current HTTP GET parameters in $_GET.
	 * The asset status can be forced to a specific value using the method paramter 'filterStatus'.
	 * Setting filterStatus to NULL allows the status to be controlled using a HTTP parameter.
	 */
	public static function fromHttpGet(?StoredAssetStatus $filterStatus = StoredAssetStatus::ACTIVE): StoredAssetQuery
	{

		// status filter (only if it's not defined in the method head)
		if ($filterStatus === NULL && isset($_GET['status']) && $_GET['status'] != "") {
			$filterStatus = StoredAssetStatus::tryFrom(intval($_GET['status']));
		}

		// License filter
		$filterLicenseType = CreatorLicenseType::tryFromSlug($_GET['license'] ?? "");
		if (!$filterLicenseType) {
			$filterLicenseType = CreatorLicenseType::ANY_LICENSE;
		}

		// assetId filter
		$filterAssetId = [];
		foreach ($_GET['id'] ?? [] as $assetId) {
			$filterAssetId[] = intval($assetId);
		}
		$filterAssetId = array_values(array_filter($filterAssetId));

		// creator filter
		$filterCreator = [];
		foreach ($_GET['creator'] ?? [] as $creatorSlug) {
			$creator = Creator::tryFromSlug($creatorSlug);
			if ($creator !== null) {
				$filterCreator[] = $creator;
			}
		}

		// type filter
		$filterType = [];
		foreach ($_GET['type'] ?? [] as $typeSlug) {
			$type = AssetType::tryFromSlug($typeSlug);
			if ($type !== null) {
				$filterType[] = $type;
			}
		}


		$splitTags = preg_split('/\s|,/', $_GET['q'] ?? "");
		$filterTag = $splitTags !== false ? array_values(array_filter(array_map('trim', $splitTags))) : [];

		return new StoredAssetQuery(
			offset: intval($_GET['offset'] ?? 0),
			limit: min(intval($_GET['limit'] ?? 150), 500),
			sort: AssetSorting::tryFrom($_GET['sort'] ?? "") ?? AssetSorting::LATEST,
			filterAssetId: $filterAssetId,
			filterTag: $filterTag,
			filterCreator: $filterCreator,
			filterType: $filterType,
			filterStatus: $filterStatus,
			filterLicenseType: $filterLicenseType,
		);
	}

	private function buildQuery(
		bool $countByCreator = false
	): Query {
		Log::write("Loading assets based on this query", $this, LogLevel::DEBUG);

		// Begin defining SQL string and parameters for prepared statement
		if ($countByCreator) {
			$sqlCommand = " SELECT creatorId, COUNT(*) AS count FROM Asset ";
		} else {
			$exponent = self::EXPONENT;
			$sqlCommand = " SELECT id,url,title,state,date,clicks,lastSuccessfulValidation,typeId,creatorId, ( 
					clicks / POW(
						ABS(
							TIMESTAMPDIFF( 
								HOUR,Asset.date,
								NOW() 
							) 
						),
						$exponent
					) * 100 + 1 
				) AS popularityScore FROM Asset ";
		}
		$sqlValues = [];

		$sqlCommand .= " WHERE TRUE ";


		foreach ($this->filterTag as $tag) {
			$sqlCommand .= " AND id IN (SELECT id FROM Tag WHERE tag = ? ) ";
			$sqlValues[] = $tag;
		}


		if (count($this->filterAssetId) > 0) {
			$ph = Database::generatePlaceholder($this->filterAssetId);
			$sqlCommand .= " AND id IN ($ph) ";
			$sqlValues = array_merge($sqlValues, $this->filterAssetId);
		}

		if (count($this->filterType) > 0) {
			$ph = Database::generatePlaceholder($this->filterType);
			$sqlCommand .= " AND typeId IN ($ph) ";
			$sqlValues = array_merge($sqlValues, $this->filterType);
		}

		// Creator filter with license type consideration
		$actualCreatorFilter = Creator::cases();

		if (!$countByCreator && count($this->filterCreator) > 0) {
			$actualCreatorFilter = $this->filterCreator;
		}

		$actualCreatorFilter = array_filter($actualCreatorFilter, function (Creator $c) {
			return $c->licenseType()->value <= $this->filterLicenseType->value;
		});


		// Skip the clause if it would not exclude anything, so the optimizer can use ordered index scans
		if (count($actualCreatorFilter) === 0) {
			$sqlCommand .= " AND FALSE ";
		} elseif (count($actualCreatorFilter) < count(Creator::cases())) {
			$ph = Database::generatePlaceholder($actualCreatorFilter);
			$sqlCommand .= " AND creatorId IN ($ph) ";
			$sqlValues = array_merge($sqlValues, array_values($actualCreatorFilter));
		}

		if ($this->filterStatus !== NULL) {
			$sqlCommand .= " AND state=? ";
			$sqlValues[] = $this->filterStatus;
		}

		// Sort
		if (!$countByCreator) {
			$sqlCommand .= match ($this->sort) {

				// Options for public display
				AssetSorting::LATEST => " ORDER BY date DESC, id DESC ",
				AssetSorting::OLDEST => " ORDER BY date ASC, id ASC ",
				AssetSorting::RANDOM => " ORDER BY RAND() ",
				AssetSorting::POPULAR => " ORDER BY popularityScore DESC, date DESC, id DESC ",

				// Options for internal editor (potentially less optimized)
				AssetSorting::LEAST_CLICKED => " ORDER BY clicks ASC ",
				AssetSorting::MOST_CLICKED => " ORDER BY clicks DESC ",
				AssetSorting::LEAST_TAGGED => " ORDER BY (SELECT COUNT(*) FROM Tag WHERE Tag.id = Asset.id) ASC ",
				AssetSorting::MOST_TAGGED => " ORDER BY (SELECT COUNT(*) FROM Tag WHERE Tag.id = Asset.id) DESC ",
				AssetSorting::LATEST_VALIDATION_SUCCESS => " ORDER BY lastSuccessfulValidation DESC, RAND() ",
				AssetSorting::OLDEST_VALIDATION_SUCCESS => " ORDER BY lastSuccessfulValidation ASC, RAND() "
			};
		}

		// Offset and Limit
		if (!$countByCreator && $this->limit != NULL) {
			// Clean up query
			$this->limit = max(1, $this->limit); // +1 to check if there are more assets available
			$this->offset = max(0, $this->offset);

			$sqlCommand .= " LIMIT ? OFFSET ? ";
			$sqlValues[] = $this->limit;
			$sqlValues[] = $this->offset;
		}

		if ($countByCreator) {
			$sqlCommand .= " GROUP BY creatorId ";
		}

		return new Query($sqlCommand, $sqlValues);
	}

	/**
	 * 
	 * @return array<int,int>
	 */
	public function executeCountByCreator(): array
	{
		$databaseResult = $this->buildQuery(true)->execute();
		$databaseOutput = [];
		while ($row = $databaseResult->fetch()) {
			$databaseOutput[$row['creatorId']] = $row['count'];
		}
		return $databaseOutput;
	}

	/**
	 * Loads the tags only for the given asset ids, so the Tag table is not aggregated as a whole.
	 * @param list<int> $assetIds
	 * @return array<int, string[]>
	 */
	private static function fetchTagsByAssetId(array $assetIds): array
	{
		$tagsByAssetId = [];
		foreach (array_chunk($assetIds, 1000) as $chunk) {
			$ph = Database::generatePlaceholder($chunk);
			$result = Database::runQuery("SELECT id, tag FROM Tag WHERE id IN ($ph)", $chunk);
			while ($row = $result->fetch()) {
				$tagsByAssetId[$row['id']][] = $row['tag'];
			}
		}
		return $tagsByAssetId;
	}

	public function execute(): StoredAssetCollection
	{

		// Fetch data from DB
		$databaseOutput = $this->buildQuery(false)->execute()->fetchAll();
		$tagsByAssetId = self::fetchTagsByAssetId(array_map('intval', array_column($databaseOutput, 'id')));

		// Prepare the final asset collection
		$output = new StoredAssetCollection();

		if ($this->limit != NULL && count($databaseOutput) == $this->limit) {
			$nextCollectionQuery = clone $this;
			$nextCollectionQuery->offset += $nextCollectionQuery->limit;
			$output->nextCollection = $nextCollectionQuery;
		}

		// Assemble the asset objects
		foreach ($databaseOutput as $row) {

			$tags = $tagsByAssetId[$row['id']] ?? [];

			$output[] = new StoredAsset(
				status: StoredAssetStatus::from($row['state']),
				id: $row['id'],
				creatorGivenId: NULL,
				title: $row['title'],
				url: $row['url'],
				date: new DateTime($row['date']),
				tags: $tags,
				clicks: intval($row['clicks']),
				type: AssetType::from($row['typeId']),
				creator: Creator::from($row['creatorId']),
				lastSuccessfulValidation: new DateTime($row['lastSuccessfulValidation'] ?? '1970-01-01 00:00:00'),
			);
		}

		Log::write("Loaded assets", ["count" => count($output), "nextCollection" => $output->nextCollection], LogLevel::DEBUG);

		return $output;
	}
}
