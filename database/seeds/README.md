# Example data for MySQL

**English** | [Bahasa Indonesia](../../docs/id/database/seeds/README.md)

The file `001_seed_demo_monitoring_reference_mysql.sql` fills the database with four invented sites and their tanks and devices. It is only for development with a local database. Do not use it to fill or change the data of the pilot.

The site codes `CONTOH-A` to `CONTOH-D`, the names `STO Contoh A` to `STO Contoh D`, and the area `Area Contoh` do not stand for real sites (_contoh_ means example). The coordinates are empty (`NULL`), so that the example data does not point to a real place on the map. The choices for **Regional** and **Wilayah** (two levels of regions) use values that the application accepts.

The internal names, the example device names, the example keys, and the links between sites, tanks, and devices are the ones that the simulator knows. The capacity, the size, the consumption, the limits of the statuses, and the sending interval also stay the same.

## Use it

First prepare the database and the settings as described in [Run it locally](../../README.md#run-it-locally). Before you run a database command, make sure that the host, the port, and the name of the database point to your own computer.

For an empty local database:

```sh
pnpm db:setup:mysql
```

To write the example data again after the migrations are applied:

```sh
pnpm db:seed:mysql
```

The file uses `INSERT ... ON DUPLICATE KEY UPDATE`: if a name already exists, its values are updated. Running it twice does not add the same site, tank, or device again. But it can overwrite example settings that you changed by hand, so only use it on a database for development.

A change in this file does not change a running database until you run the command. How to use the simulator and with which address is explained in [Try it without a device](../../README.md#try-it-without-a-device) in the README.

## Example data in memory

The mode `SOLAR_TANK_STORAGE_DRIVER="memory"` uses five example sites from `src/features/monitoring/data/mock-sites.ts`, not the four sites from this folder. The names, the visible codes, and the area are `STO Contoh A` to `STO Contoh E`, `CONTOH-A` to `CONTOH-E`, and `Area Contoh`. There are no coordinates. The four sites that share their internal name with the data for MySQL also have the same invented names and codes; one extra site only exists in memory.

The internal names and the example device names stay as they are for the simulator and for the links between the data. The values of the tanks, the readings, the consumption, the limits, the intervals, and the example keys also stay the same. These older technical names are not a list of pilot sites. A change in the example files for memory does not change the registry or the data in MySQL.
