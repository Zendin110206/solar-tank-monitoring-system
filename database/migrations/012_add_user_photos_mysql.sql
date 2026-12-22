-- Foto profil. Aditif: hanya satu tabel baru, tabel akun tidak berubah.
--
-- Fotonya JPEG persegi 320 x 320 piksel, paling besar 60 KB, dan sudah dipotong
-- di browser pemiliknya. `version` berganti setiap kali fotonya berganti, supaya
-- browser tahu kapan harus mengambilnya lagi. Bila akunnya dihapus, fotonya ikut
-- terhapus.
CREATE TABLE IF NOT EXISTS auth_user_photos (
  user_id VARCHAR(64) NOT NULL,
  version CHAR(16) NOT NULL,
  image BLOB NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_auth_user_photos_user
    FOREIGN KEY (user_id)
    REFERENCES auth_users(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
