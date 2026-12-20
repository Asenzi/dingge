CREATE TABLE IF NOT EXISTS orders (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 order_no VARCHAR(40) NOT NULL UNIQUE,
 user_id INT UNSIGNED NOT NULL,
 singer_id INT UNSIGNED NOT NULL,
 song_title VARCHAR(80) NOT NULL,
 singer_name VARCHAR(30) NOT NULL,
 service_type ENUM('now','reserve') NOT NULL,
 service_time DATETIME NOT NULL,
 address VARCHAR(300) NOT NULL,
 contact_name VARCHAR(40) NOT NULL,
 contact_phone VARCHAR(20) NOT NULL,
 remark VARCHAR(500) NOT NULL DEFAULT '',
 total_cents INT UNSIGNED NOT NULL,
 status ENUM('unpaid','paid','assigned','accepted','arrived','completed','cancelled','refunding','refunded') NOT NULL DEFAULT 'unpaid',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(singer_id) REFERENCES singer_profiles(id),
 INDEX(user_id,id), INDEX(singer_id,status,id)
);
CREATE TABLE IF NOT EXISTS order_events (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 order_id INT UNSIGNED NOT NULL,
 actor_user_id INT UNSIGNED NULL,
 actor_type ENUM('user','singer','admin') NOT NULL,
 from_status VARCHAR(20) NOT NULL,
 to_status VARCHAR(20) NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(order_id) REFERENCES orders(id)
);
