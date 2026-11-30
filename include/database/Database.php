<?php

namespace database;

use BackedEnum;
use DateTime;
use Exception;
use log\Log;
use log\LogLevel;
use PDO;
use PDOStatement;

class Database
{

	private static PDO $connection;

	/**
	 * Returns a required environment variable or throws if it is not configured.
	 */
	private static function requireEnv(string $key): string
	{
		$value = $_ENV[$key] ?? getenv($key);
		if (!is_string($value) || $value === "") {
			throw new Exception("Missing required environment variable " . $key);
		}
		return $value;
	}

	private static function initializeConnection(): void
	{
		if (!isset(self::$connection)) {
			Log::write("Initializing DB Connection", LogLevel::DEBUG);

			if (!extension_loaded("pdo_mysql")) {
				throw new Exception("The PHP extension pdo_mysql is not loaded.");
			}

			$dsn = self::requireEnv("MYSQL_DSN");
			$user = $_ENV["MYSQL_USER"] ?? getenv("MYSQL_USER");
			$password = $_ENV["MYSQL_PASSWORD"] ?? getenv("MYSQL_PASSWORD");

			self::$connection = new PDO(
				$dsn,
				is_string($user) ? $user : null,
				is_string($password) ? $password : null,
				[
					PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
					PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
					PDO::ATTR_EMULATE_PREPARES => false,
				]
			);

			// Keep the database session time zone in sync with PHP so that DateTime values written
			// by PHP and time functions evaluated by MySQL (e.g. NOW()) agree with each other.
			self::$connection->exec("SET SESSION time_zone = " . self::$connection->quote(date('P')));
			self::$connection->exec("SET SESSION group_concat_max_len = 65535");
			Log::write("Initialized MySQL DB connection", LogLevel::DEBUG);

			self::$connection->exec(
				"CREATE TABLE IF NOT EXISTS SchemaMigration (
					version INT NOT NULL PRIMARY KEY,
					appliedAt DATETIME DEFAULT CURRENT_TIMESTAMP
				)"
			);

			if (self::getSchemaVersion() == 0) {
				Log::write("Database schema version is 0, running initial migration.", LogLevel::WARNING);
				self::migrate();
			}
		}
	}

	/**
	 * Reads the content of `./sql` and runs all migration_<n>.sql files whose number is greater than the current schema version of the database in order and records each applied version.
	 * MySQL commits implicitly after DDL statements, so migrations are not wrapped in a transaction.
	 * Each migration file is split into individual statements at semicolons that end a line.
	 * @return void 
	 */
	public static function migrate(): void
	{
		self::initializeConnection();

		do {
			$ranMigrationStep = false;
			$currentVersion = self::getSchemaVersion();

			$potentialNextVersion = $currentVersion + 1;
			$potentialNextPath = __DIR__ . "/sql/migration_" . $potentialNextVersion . ".sql";

			if (file_exists($potentialNextPath)) {
				Log::write("Running migration step " . $potentialNextVersion, LogLevel::INFO);
				$sql = file_get_contents($potentialNextPath);
				if ($sql === false) {
					throw new Exception("Failed to read migration file at " . $potentialNextPath);
				}

				$statements = preg_split('/;[ \t]*(?:\r?\n|$)/', $sql) ?: [];
				foreach ($statements as $statement) {
					if (trim($statement) !== "") {
						self::$connection->exec($statement);
					}
				}

				self::runQuery("INSERT INTO SchemaMigration (version) VALUES (?)", [$potentialNextVersion]);
				$ranMigrationStep = true;
			} else {
				Log::write("No migration step found for version " . $potentialNextVersion . ", stopping migrations.", LogLevel::INFO);
			}
		} while ($ranMigrationStep);
	}

	private static function getSchemaVersion(): int
	{
		$statement = self::$connection->query("SELECT COALESCE(MAX(version), 0) FROM SchemaMigration");
		return intval($statement ? $statement->fetchColumn() : 0);
	}

	/**
	 * 
	 * @param array<mixed> $array 
	 * @return string 
	 */
	public static function generatePlaceholder(array $array): string
	{
		if (sizeof($array) < 1) {
			return "";
		} else {
			return "?" . str_repeat(",?", sizeof($array) - 1);
		}
	}

	public static function startTransaction(): void
	{
		self::initializeConnection();
		Log::write("Start transaction...", LogLevel::DEBUG);
		self::$connection->beginTransaction();
	}

	public static function commitTransaction(): void
	{
		self::initializeConnection();
		Log::write("Commit transaction...", LogLevel::DEBUG);
		self::$connection->commit();
	}

	/**
	 * Prepares and executes a statement with positional parameters.
	 * Database errors are thrown as PDOException.
	 * @param string $sql 
	 * @param array<int, mixed> $parameters 
	 * @return PDOStatement 
	 */
	public static function runQuery(string $sql, array $parameters = []): PDOStatement
	{
		Log::write("Received SQL query to run: ", ["sql" => $sql, "parameters" => $parameters], LogLevel::DEBUG);
		self::initializeConnection();

		$stmt = self::$connection->prepare($sql);

		foreach (array_values($parameters) as $index => $value) {

			// Turn any enums into their native representation and DateTime into a string
			if ($value instanceof BackedEnum) {
				$value = $value->value;
			}

			if ($value instanceof DateTime) {
				$value = $value->format('Y-m-d H:i:s');
			}

			// PDO uses 1-based indexes for positional parameters
			$stmt->bindValue($index + 1, $value, self::getPdoType($value));
		}

		$stmt->execute();

		return $stmt;
	}

	/**
	 * Determine the PDO type constant for a given value
	 */
	private static function getPdoType(mixed $value): int
	{
		if ($value === null) {
			return PDO::PARAM_NULL;
		} elseif (is_int($value) || is_bool($value)) {
			return PDO::PARAM_INT;
		} else {
			return PDO::PARAM_STR;
		}
	}

	public static function addAssetClickById(int $assetId): void
	{
		$sql = "UPDATE Asset SET clicks = clicks + 1 WHERE id = ?;";
		Database::runQuery($sql, [$assetId]);
	}

	/**
	 * Recalculate and store the popularity score for all assets.
	 */
	public static function updatePopularityScores(): void
	{
		$sql = "UPDATE Asset
			LEFT JOIN (
				SELECT creatorId, COUNT(*) + 1 AS recentAssets
				FROM Asset
				WHERE date >= NOW() - INTERVAL 14 DAY
				GROUP BY creatorId
			) AS RecentAssets ON RecentAssets.creatorId = Asset.creatorId
			SET Asset.popularityScore = (
				(COALESCE(Asset.clicks / NULLIF(ABS(TIMESTAMPDIFF(SECOND, Asset.date, NOW())) / 86400, 0), 0) + 1)
				/ COALESCE(RecentAssets.recentAssets, 1)
			);";
		Database::runQuery($sql);
	}
}
