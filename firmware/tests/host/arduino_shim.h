#pragma once

/*
  Pengganti kecil untuk bagian Arduino yang dipakai firmware, khusus tes di
  komputer. Hanya fungsi yang benar-benar dipakai yang disediakan.

  String(float, desimal) memakai printf "%.*f". Di ESP8266 angka dibentuk oleh
  dtostrf; hasilnya sama untuk nilai biasa, tetapi tes ini tidak mengklaim
  kesamaan pembulatan setiap digit dengan perangkat. Yang dibuktikan tes adalah
  bahwa v1 dan v2 menyusun kolom yang sama dari nilai yang sama, karena
  keduanya dikompilasi dengan pengganti yang sama.
*/

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <math.h>
#include <string>

#define PI 3.1415926535897932384626433832795
#define constrain(amt, low, high) ((amt) < (low) ? (low) : ((amt) > (high) ? (high) : (amt)))
using std::max;
using std::min;

class String {
 public:
  String() {}
  String(const char *text) : value_(text ? text : "") {}
  String(const std::string &text) : value_(text) {}
  explicit String(int number) : value_(std::to_string(number)) {}
  explicit String(unsigned int number) : value_(std::to_string(number)) {}
  explicit String(long number) : value_(std::to_string(number)) {}
  explicit String(unsigned long number) : value_(std::to_string(number)) {}
  explicit String(unsigned char number) : value_(std::to_string(number)) {}
  explicit String(float number, unsigned char decimals = 2) : value_(formatFloat(number, decimals)) {}
  explicit String(double number, unsigned char decimals = 2) : value_(formatFloat(number, decimals)) {}

  const char *c_str() const { return value_.c_str(); }
  unsigned int length() const { return static_cast<unsigned int>(value_.size()); }
  const std::string &str() const { return value_; }

  void trim() {
    const char *spaces = " \t\r\n\f\v";
    size_t first = value_.find_first_not_of(spaces);
    if (first == std::string::npos) {
      value_.clear();
      return;
    }
    size_t last = value_.find_last_not_of(spaces);
    value_ = value_.substr(first, last - first + 1);
  }

  bool endsWith(const char *suffix) const {
    size_t n = std::strlen(suffix);
    return value_.size() >= n && value_.compare(value_.size() - n, n, suffix) == 0;
  }

  void remove(unsigned int index) {
    if (index < value_.size()) value_.erase(index);
  }

  String &operator+=(const String &other) {
    value_ += other.value_;
    return *this;
  }
  String &operator+=(const char *other) {
    value_ += other;
    return *this;
  }

  bool operator==(const char *other) const { return value_ == other; }
  bool operator==(const String &other) const { return value_ == other.value_; }

 private:
  static std::string formatFloat(double number, unsigned char decimals) {
    if (std::isnan(number)) return "nan";
    if (std::isinf(number)) return "inf";
    char buffer[64];
    std::snprintf(buffer, sizeof(buffer), "%.*f", static_cast<int>(decimals), number);
    return buffer;
  }

  std::string value_;
};

inline String operator+(const String &left, const String &right) {
  String result = left;
  result += right;
  return result;
}
inline String operator+(const String &left, const char *right) {
  String result = left;
  result += right;
  return result;
}
inline String operator+(const char *left, const String &right) {
  String result(left);
  result += right;
  return result;
}

struct FakeIpAddress {
  std::string text;
  String toString() const { return String(text); }
};

struct FakeWiFiClass {
  int rssi = -60;
  std::string ip = "192.0.2.10";
  int RSSI() const { return rssi; }
  FakeIpAddress localIP() const { return FakeIpAddress{ip}; }
};

struct FakeSerialClass {
  template <typename T>
  void print(const T &) {}
  template <typename T>
  void print(const T &, int) {}
  void println() {}
  template <typename T>
  void println(const T &) {}
  template <typename T>
  void println(const T &, int) {}
};

inline FakeWiFiClass WiFi;
inline FakeSerialClass Serial;
