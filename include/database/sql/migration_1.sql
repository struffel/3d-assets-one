CREATE TABLE Asset (
	id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
	creatorGivenId VARCHAR(255) DEFAULT NULL,
	url VARCHAR(768) NOT NULL,
	title TEXT NOT NULL,
	state INT NOT NULL,
	date DATETIME DEFAULT NULL,
	clicks INT DEFAULT NULL,
	typeId INT NOT NULL,
	creatorId INT NOT NULL,
	lastSuccessfulValidation DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
	UNIQUE INDEX urlIndex (url),
	UNIQUE INDEX creatorGivenIdIndex (creatorId, creatorGivenId),
	INDEX stateIndex (state),
	INDEX typeIdIndex (typeId),
	INDEX creatorIdIndex (creatorId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE FetchingState (
	creatorId INT NOT NULL,
	stateKey VARCHAR(255) NOT NULL,
	stateValue TEXT,
	PRIMARY KEY (creatorId, stateKey)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE Tag (
	id INT NOT NULL,
	tag VARCHAR(255) NOT NULL,
	PRIMARY KEY (id, tag),
	INDEX tagIndex (tag),
	FOREIGN KEY (id) REFERENCES Asset (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Versioning
CREATE TABLE _CONFIG (name VARCHAR(64) PRIMARY KEY, value TEXT);

INSERT INTO
	_CONFIG (name, value)
VALUES
	('schema', '1');
