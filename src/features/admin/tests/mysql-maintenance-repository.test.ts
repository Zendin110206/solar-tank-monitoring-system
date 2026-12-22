import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const connection = {
    beginTransaction: vi.fn(async () => undefined),
    commit: vi.fn(async () => undefined),
    query: vi.fn(),
    release: vi.fn(),
    rollback: vi.fn(async () => undefined),
  };

  return {
    connection,
    pool: {
      getConnection: vi.fn(async () => connection),
    },
  };
});

vi.mock("@/lib/database/mysql-connection", () => ({
  getMysqlPool: () => mocks.pool,
}));

import {
  cleanupMonitoringDeviceRequestsInMysql,
  cleanupMonitoringTanksInMysql,
  resetMonitoringDeviceDataInMysql,
  resetMonitoringReadingsInMysql,
} from "../server/repositories/mysql-maintenance-repository";

const recordDeletion = vi.fn(async () => undefined);

// Nama lokasi dan rentang riwayat yang dibaca untuk catatan audit.
function answerSubjectQuery(statement: string) {
  if (statement.includes("s.name AS site_name")) {
    return [[{ device_code: "contoh-1", site_name: "STO Contoh" }]];
  }

  return statement.includes("MIN(received_at)")
    ? [[{ newest: null, oldest: null }]]
    : null;
}

function isSubjectQuery(statement: string): boolean {
  return answerSubjectQuery(statement) !== null;
}

describe("mysql maintenance repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clears only operational monitoring data in foreign-key-safe order", async () => {
    const counts = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    let countIndex = 0;

    mocks.connection.query.mockImplementation(async (statement: string) => {
      const subject = answerSubjectQuery(statement);

      if (subject) {
        return subject;
      }

      if (statement.trim().startsWith("SELECT")) {
        return [[{ count: counts[countIndex++] }]];
      }

      return [{ affectedRows: 1 }];
    });

    const result = await resetMonitoringDeviceDataInMysql(recordDeletion);
    const statements = mocks.connection.query.mock.calls.map(([statement]) =>
      String(statement).replace(/\s+/g, " ").trim(),
    );

    expect(result.totalRows).toBe(45);
    expect(recordDeletion).toHaveBeenCalledWith(
      mocks.connection,
      expect.objectContaining({ readingRows: 6, totalRows: 45 }),
    );
    expect(statements.filter((item) => !isSubjectQuery(item))).toEqual([
      "SELECT COUNT(*) AS count FROM monitoring_ingest_events",
      "SELECT COUNT(*) AS count FROM monitoring_device_provisioning_events",
      "SELECT COUNT(*) AS count FROM monitoring_device_packages",
      "SELECT COUNT(*) AS count FROM monitoring_device_requests",
      "SELECT COUNT(*) AS count FROM monitoring_latest_readings",
      "SELECT COUNT(*) AS count FROM monitoring_readings",
      "SELECT COUNT(*) AS count FROM monitoring_devices",
      "SELECT COUNT(*) AS count FROM monitoring_tanks",
      "SELECT COUNT(*) AS count FROM monitoring_sites",
      "DELETE FROM monitoring_ingest_events",
      "DELETE FROM monitoring_device_provisioning_events",
      "DELETE FROM monitoring_device_packages",
      "DELETE FROM monitoring_device_requests",
      "DELETE FROM monitoring_latest_readings",
      "DELETE FROM monitoring_readings",
      "DELETE FROM monitoring_devices",
      "DELETE FROM monitoring_tanks",
      "DELETE FROM monitoring_sites",
    ]);
    expect(statements.join(" ")).not.toContain("auth_");
    expect(statements.join(" ")).not.toContain("monitoring_firmware_templates");
    expect(statements.join(" ")).not.toContain("monitoring_hardware_profiles");
    expect(mocks.connection.commit).toHaveBeenCalledTimes(1);
    expect(mocks.connection.rollback).not.toHaveBeenCalled();
    expect(mocks.connection.release).toHaveBeenCalledTimes(1);
  });

  it("cleans selected device requests without touching shared auth or firmware tables", async () => {
    mocks.connection.query.mockImplementation(async (statement: string) => {
      const cleanStatement = statement.replace(/\s+/g, " ").trim();
      const subject = answerSubjectQuery(cleanStatement);

      if (subject) {
        return subject;
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_device_requests WHERE id")
      ) {
        return [
          [
            {
              device_code: "contoh-1",
              id: "request-1",
              request_code: "DR-1",
              site_name: "STO Contoh",
            },
          ],
        ];
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_devices d")
      ) {
        return [[{ id: "device-1", site_id: "site-1", tank_id: "tank-1" }]];
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_device_packages")
      ) {
        return [[{ device_id: "device-1", id: "package-1" }]];
      }

      return [{ affectedRows: 1 }];
    });

    const result = await cleanupMonitoringDeviceRequestsInMysql({
      recordDeletion,
      requestIds: ["request-1"],
    });
    const statements = mocks.connection.query.mock.calls.map(([statement]) =>
      String(statement).replace(/\s+/g, " ").trim(),
    );

    expect(result).toMatchObject({
      matchedRequestCount: 1,
      totalRows: 9,
    });
    expect(recordDeletion).toHaveBeenCalledWith(mocks.connection, {
      deviceCodes: ["contoh-1"],
      newestReadingAt: null,
      oldestReadingAt: null,
      readingRows: 1,
      requestCodes: ["DR-1"],
      siteNames: ["STO Contoh"],
      totalRows: 9,
    });
    expect(statements.join(" ")).toContain("NOT EXISTS");
    expect(statements.join(" ")).toContain("DELETE t FROM monitoring_tanks t");
    expect(statements.join(" ")).toContain("DELETE s FROM monitoring_sites s");
    expect(statements.join(" ")).not.toContain("auth_");
    expect(statements.join(" ")).not.toContain("monitoring_firmware_templates");
    expect(statements.join(" ")).not.toContain("monitoring_hardware_profiles");
    expect(mocks.connection.commit).toHaveBeenCalledTimes(1);
    expect(mocks.connection.rollback).not.toHaveBeenCalled();
    expect(mocks.connection.release).toHaveBeenCalledTimes(1);
  });

  it("cleans dashboard tank data even when the site came from older monitoring records", async () => {
    mocks.connection.query.mockImplementation(async (statement: string) => {
      const cleanStatement = statement.replace(/\s+/g, " ").trim();
      const subject = answerSubjectQuery(cleanStatement);

      if (subject) {
        return subject;
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_tanks")
      ) {
        return [[{ id: "tank-1", site_id: "site-1" }]];
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_devices")
      ) {
        return [[{ id: "device-1", site_id: "site-1", tank_id: "tank-1" }]];
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_device_packages")
      ) {
        return [
          [{ device_id: "device-1", id: "package-1", request_id: "request-1" }],
        ];
      }

      return [{ affectedRows: 1 }];
    });

    const result = await cleanupMonitoringTanksInMysql({
      recordDeletion,
      tankIds: ["tank-1"],
    });
    const statements = mocks.connection.query.mock.calls.map(([statement]) =>
      String(statement).replace(/\s+/g, " ").trim(),
    );
    const ingestDelete = statements.find((statement) =>
      statement.startsWith("DELETE FROM monitoring_ingest_events"),
    );

    expect(result).toMatchObject({
      matchedTankCount: 1,
      totalRows: 9,
    });
    expect(ingestDelete).toContain("device_id IN");
    expect(ingestDelete).toContain("request_id IN");
    expect(ingestDelete).not.toContain("tank_id");
    expect(statements.join(" ")).toContain("DELETE FROM monitoring_tanks");
    expect(statements.join(" ")).toContain("DELETE s FROM monitoring_sites s");
    expect(statements.join(" ")).not.toContain("auth_");
    expect(statements.join(" ")).not.toContain("monitoring_firmware_templates");
    expect(statements.join(" ")).not.toContain("monitoring_hardware_profiles");
    expect(mocks.connection.commit).toHaveBeenCalledTimes(1);
    expect(mocks.connection.rollback).not.toHaveBeenCalled();
    expect(mocks.connection.release).toHaveBeenCalledTimes(1);
  });

  it("resets only readings for selected dashboard tanks", async () => {
    mocks.connection.query.mockImplementation(async (statement: string) => {
      const cleanStatement = statement.replace(/\s+/g, " ").trim();
      const subject = answerSubjectQuery(cleanStatement);

      if (subject) {
        return subject;
      }

      if (
        cleanStatement.startsWith("SELECT") &&
        cleanStatement.includes("FROM monitoring_tanks")
      ) {
        return [[{ id: "tank-1" }]];
      }

      return [{ affectedRows: 3 }];
    });

    const result = await resetMonitoringReadingsInMysql({
      recordDeletion,
      tankIds: ["tank-1"],
    });
    const statements = mocks.connection.query.mock.calls.map(([statement]) =>
      String(statement).replace(/\s+/g, " ").trim(),
    );

    expect(result).toEqual({
      matchedTankCount: 1,
      readingRows: 6,
      totalRows: 6,
    });
    // Hanya riwayat isi tangki itu yang dihapus; alat dan akun tidak disentuh.
    expect(statements.filter((item) => item.startsWith("DELETE"))).toEqual([
      "DELETE FROM monitoring_latest_readings WHERE tank_id IN (?)",
      "DELETE FROM monitoring_readings WHERE tank_id IN (?)",
    ]);
    expect(statements.join(" ")).not.toContain("auth_");
    expect(mocks.connection.commit).toHaveBeenCalledTimes(1);
    expect(mocks.connection.rollback).not.toHaveBeenCalled();
    expect(mocks.connection.release).toHaveBeenCalledTimes(1);
  });
});
