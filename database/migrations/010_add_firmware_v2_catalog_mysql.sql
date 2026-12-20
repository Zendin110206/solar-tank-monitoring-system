-- Firmware v2 di katalog template firmware dan penanda paket ganti firmware.
-- Aditif: tidak mengubah baris yang sudah ada, dan aman dijalankan ulang.

-- Interval lapor yang diharapkan dari firmware ini, dalam detik. NULL berarti
-- mengikuti profil hardware (perilaku firmware v1 sejak awal: 20 detik).
ALTER TABLE monitoring_firmware_templates
  ADD COLUMN expected_report_interval_sec INT NULL AFTER source_path;

ALTER TABLE monitoring_firmware_templates
  ADD CONSTRAINT chk_monitoring_firmware_templates_interval
    CHECK (expected_report_interval_sec IS NULL OR expected_report_interval_sec >= 5);

-- Firmware v2: tanda hidup tiap 120 detik, jadi interval lapornya 120 detik.
INSERT IGNORE INTO monitoring_firmware_templates (
  id,
  template_key,
  version,
  display_name,
  source_path,
  expected_report_interval_sec,
  is_active
) VALUES
  (
    'firmware-template-esp8266-ultrasonic-v2',
    'solartank-esp8266-ultrasonic',
    'v2',
    'SolarTank ESP8266 Ultrasonic v2 (hemat kirim)',
    'firmware/templates/solartank-esp8266-ultrasonic-v2',
    120,
    TRUE
  );

-- Paket awal (initial) dibuat saat pengajuan disetujui. Paket ganti firmware
-- (firmware_change) dibuat untuk perangkat yang sudah aktif; kuncinya baru
-- berlaku setelah dipakai pertama kali oleh perangkat itu.
ALTER TABLE monitoring_device_packages
  ADD COLUMN package_purpose VARCHAR(24) NOT NULL DEFAULT 'initial' AFTER package_status;

ALTER TABLE monitoring_device_packages
  ADD CONSTRAINT chk_monitoring_device_packages_purpose
    CHECK (package_purpose IN ('initial', 'firmware_change'));
