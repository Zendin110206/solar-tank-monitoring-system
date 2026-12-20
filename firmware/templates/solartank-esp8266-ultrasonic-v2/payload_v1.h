#pragma once

/*
  Isi kiriman ke /api/ingest (kontrak perangkat v1).

  Firmware v2 mengirim kolom yang SAMA PERSIS dengan v1, dengan urutan dan
  jumlah desimal yang sama, supaya server yang tidak berubah menyimpan baris
  yang sama. Fungsi di bawah disalin dari buildPayload() v1; bedanya hanya
  sumber datanya: struct PayloadInputs, bukan variabel global. Tes di komputer
  membandingkan hasilnya dengan buildPayload() v1 yang asli.

  Tidak ada kolom tambahan (misalnya versi firmware atau alasan kirim), karena
  server menyimpan seluruh isi kiriman apa adanya, sehingga kolom baru akan
  mengubah baris yang tersimpan.

  Berkas ini memakai String Arduino. Di komputer, tes memakai pengganti
  String yang kecil.
*/

namespace ftm {

struct PayloadInputs {
  String deviceId;
  String deviceLabel;
  unsigned long expectedReportIntervalSec;
  uint32_t timestamp;
  String siteCode;
  String siteName;
  String areaLabel;
  String regionalLabel;
  String wilayahLabel;
  float latitude;
  float longitude;
  String tankShape;
  float capacityLiter;
  float lengthCm;
  float widthCm;
  float heightCm;
  float diameterCm;
  float sensorMountHeightCm;
  float lowLevelPercent;
  float criticalLevelPercent;
  float consumptionLiterPerHour;
  float distanceRawCm;
  float distanceCm;
  float fuelHeightCm;
  float volumeLiter;
  int fillPercent;
  float batteryVoltage;
  int rssi;  // dibaca sekali per kiriman, dipakai untuk ketiga kolom RSSI
  String ip;
  uint8_t ultraValidSamples;
  uint8_t ultraTimeoutSamples;
  uint8_t ultraOutOfRangeSamples;
};

inline String buildContractV1Payload(const PayloadInputs &in) {
  const bool cylinder = in.tankShape == "horizontal-cylinder";
  String payload = "{";
  payload += "\"device\":\"" + in.deviceId + "\",";
  payload += "\"device_id\":\"" + in.deviceId + "\",";
  payload += "\"device_label\":\"" + in.deviceLabel + "\",";
  payload += "\"expected_report_interval_sec\":" + String(in.expectedReportIntervalSec) + ",";
  payload += "\"ts\":" + String(in.timestamp) + ",";
  payload += "\"site_code\":\"" + in.siteCode + "\",";
  payload += "\"site_name\":\"" + in.siteName + "\",";
  payload += "\"area_label\":\"" + in.areaLabel + "\",";
  payload += "\"regional_label\":\"" + in.regionalLabel + "\",";
  payload += "\"wilayah_label\":\"" + in.wilayahLabel + "\",";
  payload += "\"lat\":" + String(in.latitude, 7) + ",";
  payload += "\"lng\":" + String(in.longitude, 7) + ",";
  payload += "\"tank_shape\":\"" + in.tankShape + "\",";
  payload += "\"tank_type\":\"" + in.tankShape + "\",";
  payload += "\"capacity_liter\":" + String(in.capacityLiter, 2) + ",";
  payload += "\"length_cm\":" + String(in.lengthCm, 2) + ",";

  if (cylinder) {
    payload += "\"diameter_cm\":" + String(in.diameterCm, 2) + ",";
  } else {
    payload += "\"width_cm\":" + String(in.widthCm, 2) + ",";
    payload += "\"height_cm\":" + String(in.heightCm, 2) + ",";
  }

  payload += "\"sensor_mount_height_cm\":" + String(in.sensorMountHeightCm, 2) + ",";
  payload += "\"low_level_percent\":" + String(in.lowLevelPercent, 2) + ",";
  payload += "\"critical_level_percent\":" + String(in.criticalLevelPercent, 2) + ",";
  payload += "\"consumption_liter_per_hour\":" + String(in.consumptionLiterPerHour, 2) + ",";
  payload += "\"distance_cm\":" + String(in.distanceCm, 1) + ",";
  payload += "\"distance\":" + String(in.distanceCm, 1) + ",";
  payload += "\"dist_cm\":" + String(in.distanceCm, 1) + ",";
  payload += "\"dist\":" + String(in.distanceCm, 1) + ",";
  payload += "\"h_cm\":" + String(in.fuelHeightCm, 2) + ",";
  payload += "\"local_H_cm\":" + String(in.fuelHeightCm, 2) + ",";
  payload += "\"volume\":" + String(in.volumeLiter, 2) + ",";
  payload += "\"percent\":" + String(in.fillPercent) + ",";
  payload += "\"voltage\":" + String(in.batteryVoltage, 2) + ",";
  payload += "\"rssi\":" + String(in.rssi) + ",";
  payload += "\"wifi_rssi\":" + String(in.rssi) + ",";
  payload += "\"ip\":\"" + in.ip + "\",";
  payload += "\"site\":{";
  payload += "\"code\":\"" + in.siteCode + "\",";
  payload += "\"name\":\"" + in.siteName + "\",";
  payload += "\"area_label\":\"" + in.areaLabel + "\",";
  payload += "\"regional_label\":\"" + in.regionalLabel + "\",";
  payload += "\"wilayah_label\":\"" + in.wilayahLabel + "\",";
  payload += "\"lat\":" + String(in.latitude, 7) + ",";
  payload += "\"lng\":" + String(in.longitude, 7);
  payload += "},";
  payload += "\"tank\":{";
  payload += "\"shape\":\"" + in.tankShape + "\",";
  payload += "\"type\":\"" + in.tankShape + "\",";
  payload += "\"capacity_liter\":" + String(in.capacityLiter, 2) + ",";
  payload += "\"length_cm\":" + String(in.lengthCm, 2) + ",";

  if (cylinder) {
    payload += "\"diameter_cm\":" + String(in.diameterCm, 2) + ",";
  } else {
    payload += "\"width_cm\":" + String(in.widthCm, 2) + ",";
    payload += "\"height_cm\":" + String(in.heightCm, 2) + ",";
  }

  payload += "\"sensor_mount_height_cm\":" + String(in.sensorMountHeightCm, 2);
  payload += "},";
  payload += "\"raw\":{";
  payload += "\"device\":\"" + in.deviceId + "\",";
  payload += "\"device_id\":\"" + in.deviceId + "\",";
  payload += "\"device_label\":\"" + in.deviceLabel + "\",";
  payload += "\"site_code\":\"" + in.siteCode + "\",";
  payload += "\"distance_raw_cm\":" + String(in.distanceRawCm, 1) + ",";
  payload += "\"distance_cm\":" + String(in.distanceCm, 1) + ",";
  payload += "\"local_H_cm\":" + String(in.fuelHeightCm, 2) + ",";
  payload += "\"H_cm\":" + String(in.fuelHeightCm, 2) + ",";
  payload += "\"local_volume_l\":" + String(in.volumeLiter, 2) + ",";
  payload += "\"volume\":" + String(in.volumeLiter, 2) + ",";
  payload += "\"local_percent\":" + String(in.fillPercent) + ",";
  payload += "\"percent\":" + String(in.fillPercent) + ",";
  payload += "\"wifi_rssi\":" + String(in.rssi) + ",";
  payload += "\"ultra_valid_samples\":" + String(in.ultraValidSamples) + ",";
  payload += "\"ultra_timeout_samples\":" + String(in.ultraTimeoutSamples) + ",";
  payload += "\"ultra_out_of_range_samples\":" + String(in.ultraOutOfRangeSamples) + ",";
  payload += "\"ip\":\"" + in.ip + "\"";
  payload += "}}";
  return payload;
}

}  // namespace ftm
