// Database Layer - Clean abstraction over SQLite (Repository Pattern)
import Database from 'better-sqlite3';
import { Success, Failure } from '../domain/types.js';

export class DatabaseConnection {
  constructor(dbPath = 'weather_app_v2.db') {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.initializeTables();
  }

  // Initialize database schema (Stallman's standards compliance)
  initializeTables() {
    const createUsers = this.db.prepare(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
      )
    `);

    const createLocations = this.db.prepare(`
      CREATE TABLE IF NOT EXISTS locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )
    `);

    const createIndexes = [
      this.db.prepare('CREATE INDEX IF NOT EXISTS idx_users_username ON users (username)'),
      this.db.prepare('CREATE INDEX IF NOT EXISTS idx_locations_user_id ON locations (user_id)'),
      this.db.prepare('CREATE INDEX IF NOT EXISTS idx_locations_coordinates ON locations (latitude, longitude)'),
    ];

    // Execute schema creation in transaction (ACID compliance)
    const transaction = this.db.transaction(() => {
      createUsers.run();
      createLocations.run();
      createIndexes.forEach(index => index.run());
    });

    transaction();
  }

  close() {
    this.db.close();
  }
}

// User Repository - Data access layer for users (Clean Architecture)
export class UserRepository {
  constructor(db) {
    this.db = db;
    this.findByIdStmt = this.db.prepare('SELECT * FROM users WHERE id = ?');
    this.findByUsernameStmt = this.db.prepare('SELECT * FROM users WHERE username = ?');
    this.createStmt = this.db.prepare(`
      INSERT INTO users (username, password_hash) 
      VALUES (?, ?) 
      RETURNING id, username, created_at
    `);
    this.deleteStmt = this.db.prepare('DELETE FROM users WHERE id = ?');
  }

  // Find user by ID (pure data access)
  findById(id) {
    try {
      const row = this.findByIdStmt.get(id);
      if (!row) {
        return Failure('USER_NOT_FOUND', 'User not found');
      }

      return Success({
        id: row.id,
        username: row.username,
        passwordHash: row.password_hash,
        createdAt: new Date(row.created_at * 1000),
      });
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to find user', error.message);
    }
  }

  // Find user by username (for authentication)
  findByUsername(username) {
    try {
      const row = this.findByUsernameStmt.get(username);
      if (!row) {
        return Failure('USER_NOT_FOUND', 'User not found');
      }

      return Success({
        id: row.id,
        username: row.username,
        passwordHash: row.password_hash,
        createdAt: new Date(row.created_at * 1000),
      });
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to find user', error.message);
    }
  }

  // Create new user
  create(username, passwordHash) {
    try {
      const row = this.createStmt.get(username, passwordHash);
      return Success({
        id: row.id,
        username: row.username,
        createdAt: new Date(row.created_at * 1000),
      });
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return Failure('USERNAME_EXISTS', 'Username already exists');
      }
      return Failure('DATABASE_ERROR', 'Failed to create user', error.message);
    }
  }

  // Delete user (cascade deletes locations)
  delete(id) {
    try {
      const result = this.deleteStmt.run(id);
      if (result.changes === 0) {
        return Failure('USER_NOT_FOUND', 'User not found');
      }
      return Success(true);
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to delete user', error.message);
    }
  }
}

// Location Repository - Data access layer for locations
export class LocationRepository {
  constructor(db) {
    this.db = db;
    this.findByIdStmt = this.db.prepare('SELECT * FROM locations WHERE id = ?');
    this.findByUserStmt = this.db.prepare(`
      SELECT * FROM locations 
      WHERE user_id = ? 
      ORDER BY created_at DESC
    `);
    this.createStmt = this.db.prepare(`
      INSERT INTO locations (user_id, name, latitude, longitude) 
      VALUES (?, ?, ?, ?) 
      RETURNING id, user_id, name, latitude, longitude, created_at
    `);
    this.deleteStmt = this.db.prepare('DELETE FROM locations WHERE id = ? AND user_id = ?');
  }

  // Find location by ID
  findById(id) {
    try {
      const row = this.findByIdStmt.get(id);
      if (!row) {
        return Failure('LOCATION_NOT_FOUND', 'Location not found');
      }

      return Success(this.mapRowToLocation(row));
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to find location', error.message);
    }
  }

  // Find all locations for a user
  findByUser(userId) {
    try {
      const rows = this.findByUserStmt.all(userId);
      const locations = rows.map(row => this.mapRowToLocation(row));
      return Success(locations);
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to find locations', error.message);
    }
  }

  // Create new location
  create(userId, name, latitude, longitude) {
    try {
      const row = this.createStmt.get(userId, name, latitude, longitude);
      return Success(this.mapRowToLocation(row));
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to create location', error.message);
    }
  }

  // Delete location (only if owned by user)
  delete(id, userId) {
    try {
      const result = this.deleteStmt.run(id, userId);
      if (result.changes === 0) {
        return Failure('LOCATION_NOT_FOUND', 'Location not found');
      }
      return Success(true);
    } catch (error) {
      return Failure('DATABASE_ERROR', 'Failed to delete location', error.message);
    }
  }

  // Map database row to domain object (Hickey's data transformation)
  mapRowToLocation(row) {
    return {
      id: row.id,
      userId: row.user_id,
      name: row.name,
      latitude: row.latitude,
      longitude: row.longitude,
      createdAt: new Date(row.created_at * 1000),
    };
  }
}