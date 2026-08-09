import assert from "node:assert/strict";
import test from "node:test";

import {
  CUT_FLAGS,
  classifySongCut,
  parseSongMetadata,
  parseXSanityCharts,
} from "../scripts/xsanity/parse.mts";

function chart(tags: string, notes = "10000\n;") {
  return `#NOTEDATA:;\n${tags}\n#NOTES:\n${notes}`;
}

test("imports only supported single and double charts through level 29", () => {
  const result = parseXSanityCharts([
    {
      name: "song.ssc",
      contents:
        chart("#STEPSTYPE:pump-single;\n#METER:29;\n#CREDIT:A;") +
        chart("#STEPSTYPE:pump-double;\n#METER:29;\n#CREDIT:B;") +
        chart("#STEPSTYPE:pump-double;\n#METER:30;\n#CREDIT:C;") +
        chart("#STEPSTYPE:pump-halfdouble;\n#METER:12;"),
    },
  ]);

  assert.deepEqual(
    result.charts.map(({ style, diffClass, lvl }) => ({
      style,
      diffClass,
      lvl,
    })),
    [
      { style: "solo", diffClass: "S", lvl: 29 },
      { style: "solo", diffClass: "D", lvl: 29 },
    ],
  );
  assert.deepEqual(
    result.skipped.map((item) => item.reason),
    ["over-level-limit", "unsupported-mode"],
  );
});

test("rejects quest, hidden, and unreleased charts regardless of meter", () => {
  const result = parseXSanityCharts([
    {
      name: "Unreleased.ssc.ext",
      contents:
        chart("#STEPSTYPE:pump-single;\n#METER:12;\n#DESCRIPTION:Quest;") +
        chart("#STEPSTYPE:pump-double;\n#METER:20;\n#LABELTYPE:HIDDEN;"),
    },
  ]);
  assert.equal(result.charts.length, 0);
  assert.ok(result.skipped.every((item) => item.reason === "excluded-marker"));
});

test("does not reject a regular chart only because the song path contains Hidden", () => {
  const result = parseXSanityCharts([
    {
      name: "06.EXCEED~ZERO/[Remix] 2nd Hidden Remix/song.ssc",
      contents: chart("#STEPSTYPE:pump-single;\n#METER:17;"),
    },
  ]);
  assert.equal(result.charts.length, 1);
  assert.equal(result.skipped.length, 0);
});

test("maps an explicit 2P Coop 16 chart to C2 level 16", () => {
  const result = parseXSanityCharts([
    {
      name: "song.ssc",
      contents: chart(
        "#CHARTNAME:2P Coop 16;\n#STEPSTYPE:pump-double-p;\n#DESCRIPTION:DP 16 UCS;\n#PLAYERS:2;\n#METER:50;\n#CREDIT:VENTUS;",
      ),
    },
  ]);
  assert.deepEqual(result.charts, [
    {
      style: "coop",
      diffClass: "C2",
      lvl: 16,
      author: "VENTUS",
      extras: ["2P Coop 16", "DP 16 UCS"],
    },
  ]);
});

test("rejects coop and performance sentinels without a reliable level", () => {
  const result = parseXSanityCharts([
    {
      name: "song.ssc",
      contents:
        chart(
          "#CHARTNAME:COOP x02;\n#STEPSTYPE:pump-double-p;\n#PLAYERS:2;\n#METER:50;",
        ) +
        chart(
          "#STEPSTYPE:pump-double-p;\n#DESCRIPTION:DP NEW;\n#PLAYERS:2;\n#METER:99;",
        ),
    },
  ]);
  assert.equal(result.charts.length, 0);
  assert.deepEqual(
    result.skipped.map((item) => item.reason),
    ["ambiguous-coop", "unsupported-mode"],
  );
});

test("merges extension charts and removes only exact duplicate blocks", () => {
  const sameChart = chart("#STEPSTYPE:pump-single;\n#METER:12;");
  const result = parseXSanityCharts([
    { name: "main.ssc", contents: sameChart },
    {
      name: "extra.ssc.ext",
      contents:
        sameChart + chart("#STEPSTYPE:pump-double;\n#METER:18;", "01000\n;"),
    },
  ]);
  assert.equal(result.charts.length, 2);
  assert.equal(result.duplicateCount, 1);
});

test("uses SONGTYPE before conservative path fallbacks", () => {
  assert.equal(
    classifySongCut("#SONGTYPE:FULLSONG;", "[Remix] Song"),
    CUT_FLAGS.FULLSONG,
  );
  assert.equal(classifySongCut("", "[Short Cut] Song"), CUT_FLAGS.SHORTCUT);
  assert.equal(classifySongCut("", "[Remix] Song"), CUT_FLAGS.REMIX);
  assert.equal(classifySongCut("#SONGTYPE:SPECIAL;"), CUT_FLAGS.ARCADE);
});

test("parses metadata and ignores extreme BPM timing sentinels", () => {
  const metadata = parseSongMetadata(`
#TITLE:MURDOCH;
#ARTIST:WONDERTRAVELER Project;
#BANNER:16A9_B.png;
#BPMS:0.000=179.000,286.000=100000.000,294.000=179.000;
#SONGTYPE:ARCADE;
${chart("#STEPSTYPE:pump-single;\n#METER:18;")}
`);
  assert.equal(metadata.title, "MURDOCH");
  assert.equal(metadata.bpm, "179");
  assert.equal(metadata.cut, CUT_FLAGS.ARCADE);
  assert.deepEqual(metadata.imageCandidates, ["16A9_B.png"]);
});
