<?php

namespace database;

use PDOStatement;

class Query
{

	/**
	 * 
	 * @param string $sql 
	 * @param array<int,mixed> $params 
	 * @return void 
	 */
	public function __construct(
		public string $sql,
		public array $params = []
	) {}

	public function execute(): PDOStatement
	{
		return Database::runQuery($this->sql, $this->params);
	}
}
