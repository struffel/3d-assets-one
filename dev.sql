-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: db
-- Erstellungszeit: 30. Nov 2026 um 14:01
-- Server-Version: 8.0.46
-- PHP-Version: 8.3.26

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Datenbank: `3d1`
--

-- --------------------------------------------------------

--
-- Tabellenstruktur für Tabelle `Asset`
--

CREATE TABLE `Asset` (
  `id` int NOT NULL,
  `creatorGivenId` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `url` varchar(768) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `title` text CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `state` int NOT NULL,
  `date` datetime DEFAULT NULL,
  `clicks` int DEFAULT NULL,
  `typeId` int NOT NULL,
  `creatorId` int NOT NULL,
  `lastSuccessfulValidation` datetime DEFAULT CURRENT_TIMESTAMP,
  `popularityScore` double DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- --------------------------------------------------------

--
-- Tabellenstruktur für Tabelle `CreatorAvailability`
--

CREATE TABLE `CreatorAvailability` (
  `creatorId` int NOT NULL,
  `lastChecked` datetime DEFAULT CURRENT_TIMESTAMP,
  `lastAvailable` datetime DEFAULT NULL,
  `failedAttempts` int DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- --------------------------------------------------------

--
-- Tabellenstruktur für Tabelle `FetchingState`
--

CREATE TABLE `FetchingState` (
  `creatorId` int NOT NULL,
  `stateKey` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `stateValue` text CHARACTER SET utf8mb4 COLLATE utf8mb4_bin
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- --------------------------------------------------------

--
-- Tabellenstruktur für Tabelle `Tag`
--

CREATE TABLE `Tag` (
  `id` int NOT NULL,
  `tag` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- --------------------------------------------------------

--
-- Tabellenstruktur für Tabelle `_CONFIG`
--

CREATE TABLE `_CONFIG` (
  `name` varchar(64) NOT NULL,
  `value` text
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Daten für Tabelle `_CONFIG`
--

INSERT INTO `_CONFIG` (`name`, `value`) VALUES
('schema', '3');

--
-- Indizes der exportierten Tabellen
--

--
-- Indizes für die Tabelle `Asset`
--
ALTER TABLE `Asset`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `urlIndex` (`url`),
  ADD UNIQUE KEY `creatorGivenIdIndex` (`creatorId`,`creatorGivenId`),
  ADD KEY `stateIndex` (`state`),
  ADD KEY `typeIdIndex` (`typeId`),
  ADD KEY `creatorIdIndex` (`creatorId`),
  ADD KEY `popularityScoreIndex` (`popularityScore`);

--
-- Indizes für die Tabelle `CreatorAvailability`
--
ALTER TABLE `CreatorAvailability`
  ADD PRIMARY KEY (`creatorId`);

--
-- Indizes für die Tabelle `FetchingState`
--
ALTER TABLE `FetchingState`
  ADD PRIMARY KEY (`creatorId`,`stateKey`);

--
-- Indizes für die Tabelle `Tag`
--
ALTER TABLE `Tag`
  ADD PRIMARY KEY (`id`,`tag`),
  ADD KEY `tagIndex` (`tag`);

--
-- Indizes für die Tabelle `_CONFIG`
--
ALTER TABLE `_CONFIG`
  ADD PRIMARY KEY (`name`);

--
-- AUTO_INCREMENT für exportierte Tabellen
--

--
-- AUTO_INCREMENT für Tabelle `Asset`
--
ALTER TABLE `Asset`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- Constraints der exportierten Tabellen
--

--
-- Constraints der Tabelle `Tag`
--
ALTER TABLE `Tag`
  ADD CONSTRAINT `Tag_ibfk_1` FOREIGN KEY (`id`) REFERENCES `Asset` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
