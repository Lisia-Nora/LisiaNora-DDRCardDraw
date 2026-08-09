import assert from "node:assert/strict";
import test from "node:test";
import {
  deduplicateUltraStarRows,
  parseUltraStarExport,
} from "../scripts/ultrastar/parse.mts";

const header =
  "Title~Artist~CreatorName~Year~Language~Genre~Duration~Hash~Duet\r\n";

test("parses the extra quote layer used by the UltraStar export", () => {
  const parsed = parseUltraStarExport(
    header +
      '"""Ona czuje we mnie piniądz"""~"""Łobuzy"""~"""kxD"""~"""2015"""~"""Polish"""~"""Disco polo"""~"""177.9"""~"""8BE7F0364A25AF144B93F2861A48FF97"""~"""false"""\r\n',
  );
  assert.deepEqual(parsed.invalidHeaders, []);
  assert.equal(parsed.parseErrors.length, 0);
  assert.equal(parsed.rows[0].Title, "Ona czuje we mnie piniądz");
  assert.equal(parsed.rows[0].Artist, "Łobuzy");
  assert.equal(parsed.rows[0].Hash, "8BE7F0364A25AF144B93F2861A48FF97");
});

test("chooses the more complete record for a duplicate hash", () => {
  const empty = parseUltraStarExport(
    header +
      '""""""~""""""~""""""~""""""~""""""~""""""~"""0"""~"""AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"""~"""false"""\r\n' +
      '"""Song"""~"""Artist"""~"""Creator"""~"""2020"""~"""English"""~"""Pop"""~"""180"""~"""AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"""~"""false"""\r\n',
  );
  const deduplicated = deduplicateUltraStarRows(empty.rows);
  assert.equal(deduplicated.rows.length, 1);
  assert.equal(deduplicated.rows[0].Title, "Song");
  assert.equal(deduplicated.duplicates.length, 1);
});

test("removes exact song duplicates with different hashes", () => {
  const parsed = parseUltraStarExport(
    header +
      '"""Song"""~"""Artist"""~"""Creator"""~"""2020"""~"""English"""~"""Pop"""~"""180"""~"""BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"""~"""false"""\r\n' +
      '"""Song"""~"""Artist"""~"""Creator"""~"""2020"""~"""English"""~"""Pop"""~"""180"""~"""AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"""~"""false"""\r\n',
  );
  const deduplicated = deduplicateUltraStarRows(parsed.rows);
  assert.equal(deduplicated.rows.length, 1);
  assert.equal(deduplicated.rows[0].Hash, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  assert.equal(deduplicated.duplicateSongs.length, 1);
});

test("keeps solo and duet variants as separate songs", () => {
  const parsed = parseUltraStarExport(
    header +
      '"""Song"""~"""Artist"""~"""Creator"""~"""2020"""~"""English"""~"""Pop"""~"""180"""~"""AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"""~"""false"""\r\n' +
      '"""Song"""~"""Artist"""~"""Creator"""~"""2020"""~"""English"""~"""Pop"""~"""180"""~"""BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"""~"""true"""\r\n',
  );
  const deduplicated = deduplicateUltraStarRows(parsed.rows);
  assert.equal(deduplicated.rows.length, 2);
  assert.equal(deduplicated.duplicateSongs.length, 0);
});

test("does not merge incomplete songs with different hashes", () => {
  const parsed = parseUltraStarExport(
    header +
      '""""""~""""""~""""""~""""""~""""""~""""""~"""0"""~"""AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"""~"""false"""\r\n' +
      '""""""~""""""~""""""~""""""~""""""~""""""~"""0"""~"""BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB"""~"""false"""\r\n',
  );
  const deduplicated = deduplicateUltraStarRows(parsed.rows);
  assert.equal(deduplicated.rows.length, 2);
  assert.equal(deduplicated.duplicateSongs.length, 0);
});
