-- Inferred schema for the PokemonVGC app (structure only, no data).
-- If you have a real dump of the PokemonVGC database, drop the .sql file
-- into db/init/ and remove this file (or keep it - CREATE TABLE IF NOT EXISTS
-- is used throughout, so a dump loaded after it will take precedence).

USE PokemonVGC;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(20) NOT NULL,
  email VARCHAR(200) NOT NULL UNIQUE,
  pass VARCHAR(200) NOT NULL,
  role ENUM('player','admin') NOT NULL DEFAULT 'player'
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(128) NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_refresh_user (user_id),
  INDEX idx_refresh_token (token)
);

CREATE TABLE IF NOT EXISTS player (
  user_id INT PRIMARY KEY,
  pokemon_sid INT NULL
);

CREATE TABLE IF NOT EXISTS pokemon (
  sid INT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  INDEX idx_pokemon_name (name)
);

CREATE TABLE IF NOT EXISTS pokemon_types (
  pokemon_sid INT NOT NULL,
  type_name VARCHAR(50),
  type_name1 VARCHAR(50),
  INDEX idx_pt_sid (pokemon_sid)
);

CREATE TABLE IF NOT EXISTS pokemon_abilities (
  pokemon_sid INT NOT NULL,
  ability_name VARCHAR(100),
  INDEX idx_pa_sid (pokemon_sid)
);

CREATE TABLE IF NOT EXISTS bst (
  pokemon_sid INT PRIMARY KEY,
  hp INT, attack INT, sp_atk INT, defence INT, sp_def INT, spd INT
);

CREATE TABLE IF NOT EXISTS types (
  name VARCHAR(50) PRIMARY KEY,
  strength TEXT,
  weakness TEXT
);

CREATE TABLE IF NOT EXISTS moves (
  code VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type_name VARCHAR(50),
  power INT,
  accuracy INT,
  category VARCHAR(20),
  effect TEXT,
  INDEX idx_moves_name (name)
);

CREATE TABLE IF NOT EXISTS pokemon_moves (
  pokemon_sid INT NOT NULL,
  move_code VARCHAR(50) NOT NULL,
  INDEX idx_pm_sid (pokemon_sid),
  INDEX idx_pm_code (move_code)
);

CREATE TABLE IF NOT EXISTS regions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  catch_rate INT
);

CREATE TABLE IF NOT EXISTS encounters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  region_id INT NOT NULL,
  pokemon_sid INT,
  encounter_rate INT,
  method VARCHAR(100),
  INDEX idx_enc_region (region_id)
);

CREATE TABLE IF NOT EXISTS gyms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gym_name VARCHAR(100),
  leader VARCHAR(100),
  region VARCHAR(100),
  gym_number INT,
  INDEX idx_gyms_region (region, gym_number)
);

CREATE TABLE IF NOT EXISTS elite_four (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100),
  region VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS user_gym_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  gym_id INT NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  UNIQUE KEY uq_user_gym (user_id, gym_id)
);

CREATE TABLE IF NOT EXISTS user_elite_four_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  region VARCHAR(100) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  UNIQUE KEY uq_user_elite (user_id, region)
);

CREATE TABLE IF NOT EXISTS teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  team_name VARCHAR(100) NOT NULL,
  format VARCHAR(50) DEFAULT 'VGC',
  created_at DATETIME,
  UNIQUE KEY uq_player_team (player_id, team_name)
);

CREATE TABLE IF NOT EXISTS team_pokemon (
  id INT AUTO_INCREMENT PRIMARY KEY,
  team_id INT NOT NULL,
  slot INT,
  pokemon_sid INT,
  item_no INT,
  ability_name VARCHAR(100),
  nature VARCHAR(50),
  level INT,
  gender VARCHAR(10),
  shiny TINYINT DEFAULT 0,
  INDEX idx_tp_team (team_id),
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_pokemon_moves (
  id INT AUTO_INCREMENT PRIMARY KEY,
  team_pokemon_id INT NOT NULL,
  move_code VARCHAR(50) NOT NULL,
  slot INT,
  INDEX idx_tpm_tp (team_pokemon_id),
  FOREIGN KEY (team_pokemon_id) REFERENCES team_pokemon(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_pokemon_evs (
  team_pokemon_id INT PRIMARY KEY,
  hp INT, atk INT, def INT, spa INT, spd INT, spe INT,
  FOREIGN KEY (team_pokemon_id) REFERENCES team_pokemon(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_pokemon_ivs (
  team_pokemon_id INT PRIMARY KEY,
  hp INT, atk INT, def INT, spa INT, spd INT, spe INT,
  FOREIGN KEY (team_pokemon_id) REFERENCES team_pokemon(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS items (
  item_no INT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS nature (
  name VARCHAR(50) PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS ability (
  name VARCHAR(100) PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS admin (
  user_id INT PRIMARY KEY
);
