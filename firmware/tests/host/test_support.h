#pragma once

// Kerangka tes yang sangat kecil: tanpa pustaka luar, cukup g++.

#include <cstdio>
#include <cstring>
#include <string>

namespace testsupport {

inline int &failures() {
  static int count = 0;
  return count;
}

inline int &checks() {
  static int count = 0;
  return count;
}

inline void report(bool ok, const char *expression, const char *file, int line,
                   const std::string &detail = "") {
  checks()++;
  if (ok) return;
  failures()++;
  std::printf("GAGAL %s:%d  %s %s\n", file, line, expression, detail.c_str());
}

}  // namespace testsupport

#define CHECK(expr) testsupport::report((expr), #expr, __FILE__, __LINE__)

#define CHECK_EQ(actual, expected)                                                    \
  do {                                                                                \
    const auto actualValue = (actual);                                                \
    const auto expectedValue = (expected);                                            \
    testsupport::report(actualValue == expectedValue, #actual " == " #expected,      \
                        __FILE__, __LINE__);                                          \
  } while (0)

#define CHECK_NEAR(actual, expected, tolerance)                                       \
  do {                                                                                \
    const double actualValue = (actual);                                              \
    const double expectedValue = (expected);                                          \
    char detail[96];                                                                  \
    std::snprintf(detail, sizeof(detail), "(dapat %.6f, harap %.6f)", actualValue,   \
                  expectedValue);                                                     \
    testsupport::report(actualValue - expectedValue <= (tolerance) &&                 \
                          expectedValue - actualValue <= (tolerance),                 \
                        #actual " ~= " #expected, __FILE__, __LINE__, detail);       \
  } while (0)
