-- Pemeliharaan perangkat jarak jauh (firmware v2): check-in perangkat,
-- setelan jarak jauh, dan pembaruan program lewat internet.
-- Aditif: hanya tabel baru, tidak mengubah tabel atau baris yang sudah ada.
--
-- Aturan yang dijaga tabel ini (lihat docs/firmware-v2.md):
-- - setelan baru "applied" hanya setelah perangkat melapor memakainya;
-- - pembaruan baru "success" hanya setelah perangkat melapor versi barunya;
-- - satu perangkat paling banyak punya satu setelan pending dan satu pembaruan
--   aktif (dijaga kolom unik di bawah, bukan hanya oleh kode).

-- Laporan check-in terakhir per perangkat: apa yang SEDANG dijalankan alat.
CREATE TABLE IF NOT EXISTS monitoring_device_maintenance_state (
  device_id VARCHAR(64) NOT NULL,
  firmware_release VARCHAR(16) NOT NULL,
  hardware_profile_code VARCHAR(80) NOT NULL,
  remote_ota_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  sample_interval_sec INT NOT NULL,
  heartbeat_interval_sec INT NOT NULL,
  change_percent_tenths INT NOT NULL,
  change_threshold_liter DECIMAL(10, 2) NOT NULL DEFAULT 0,
  applied_config_id VARCHAR(64) NULL,
  first_check_in_at TIMESTAMP(3) NOT NULL,
  last_check_in_at TIMESTAMP(3) NOT NULL,
  PRIMARY KEY (device_id),
  CONSTRAINT fk_monitoring_device_maintenance_state_device
    FOREIGN KEY (device_id)
    REFERENCES monitoring_devices(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Setelan jarak jauh yang diminta admin. Nilai ambang perubahan disimpan dalam
-- persepuluhan persen (30 = 3,0 %) supaya perbandingan dengan laporan perangkat
-- tidak bergantung pada pembulatan bilangan pecahan.
CREATE TABLE IF NOT EXISTS monitoring_device_config_changes (
  id VARCHAR(64) NOT NULL,
  device_id VARCHAR(64) NOT NULL,
  sample_interval_sec INT NOT NULL,
  heartbeat_interval_sec INT NOT NULL,
  change_percent_tenths INT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  device_reason VARCHAR(32) NULL,
  created_by_user_id VARCHAR(64) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  delivered_at TIMESTAMP(3) NULL,
  delivery_count INT NOT NULL DEFAULT 0,
  resolved_at TIMESTAMP(3) NULL,
  pending_device_id VARCHAR(64)
    GENERATED ALWAYS AS (CASE WHEN status = 'pending' THEN device_id ELSE NULL END) VIRTUAL,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_monitoring_device_config_changes_pending (pending_device_id),
  KEY idx_monitoring_device_config_changes_device_created (device_id, created_at),
  CONSTRAINT fk_monitoring_device_config_changes_device
    FOREIGN KEY (device_id)
    REFERENCES monitoring_devices(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT chk_monitoring_device_config_changes_status
    CHECK (status IN ('pending', 'applied', 'rejected', 'replaced')),
  CONSTRAINT chk_monitoring_device_config_changes_values
    CHECK (
      sample_interval_sec BETWEEN 5 AND 300
      AND heartbeat_interval_sec BETWEEN 30 AND 600
      AND heartbeat_interval_sec >= sample_interval_sec
      AND change_percent_tenths BETWEEN 10 AND 200
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Program (image) yang sudah ditandatangani pengembang, khusus satu perangkat.
-- Isinya disimpan terenkripsi di folder FTM_FIRMWARE_IMAGE_DIR, bukan di sini.
CREATE TABLE IF NOT EXISTS monitoring_firmware_images (
  id VARCHAR(64) NOT NULL,
  device_id VARCHAR(64) NOT NULL,
  firmware_release VARCHAR(16) NOT NULL,
  hardware_profile_code VARCHAR(80) NOT NULL,
  size_bytes INT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  storage_name VARCHAR(96) NOT NULL,
  uploaded_by_user_id VARCHAR(64) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uniq_monitoring_firmware_images_storage (storage_name),
  KEY idx_monitoring_firmware_images_device_created (device_id, created_at),
  CONSTRAINT fk_monitoring_firmware_images_device
    FOREIGN KEY (device_id)
    REFERENCES monitoring_devices(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT chk_monitoring_firmware_images_size
    CHECK (size_bytes > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pembaruan program untuk satu perangkat.
CREATE TABLE IF NOT EXISTS monitoring_device_firmware_updates (
  id VARCHAR(64) NOT NULL,
  device_id VARCHAR(64) NOT NULL,
  image_id VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  from_release VARCHAR(16) NULL,
  target_release VARCHAR(16) NOT NULL,
  attempt_count INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  retry_after TIMESTAMP(3) NULL,
  last_error VARCHAR(32) NULL,
  -- Laporan gagal dihitung satu kali per tawaran: hanya bila pembaruan sudah
  -- ditawarkan lagi sejak kegagalan terakhir (laporan dobel tidak dihitung).
  last_offered_at TIMESTAMP(3) NULL,
  last_failure_at TIMESTAMP(3) NULL,
  created_by_user_id VARCHAR(64) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  started_at TIMESTAMP(3) NULL,
  last_progress_at TIMESTAMP(3) NULL,
  finished_at TIMESTAMP(3) NULL,
  active_device_id VARCHAR(64)
    GENERATED ALWAYS AS (
      CASE WHEN status IN ('pending', 'in_progress') THEN device_id ELSE NULL END
    ) VIRTUAL,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_monitoring_device_firmware_updates_active (active_device_id),
  KEY idx_monitoring_device_firmware_updates_device_created (device_id, created_at),
  KEY idx_monitoring_device_firmware_updates_image (image_id),
  CONSTRAINT fk_monitoring_device_firmware_updates_device
    FOREIGN KEY (device_id)
    REFERENCES monitoring_devices(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_monitoring_device_firmware_updates_image
    FOREIGN KEY (image_id)
    REFERENCES monitoring_firmware_images(id)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT chk_monitoring_device_firmware_updates_status
    CHECK (status IN ('pending', 'in_progress', 'success', 'failed', 'cancelled')),
  CONSTRAINT chk_monitoring_device_firmware_updates_attempts
    CHECK (attempt_count >= 0 AND max_attempts BETWEEN 1 AND 10)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
