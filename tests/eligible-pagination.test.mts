import assert from "node:assert/strict";
import test from "node:test";

import {
  ELIGIBLE_CHARTS_PAGE_SIZE,
  getPagination,
} from "../src/eligible-charts/pagination.ts";

test("paginates large eligible chart collections", () => {
  assert.deepEqual(getPagination(17_713, 0), {
    page: 0,
    pageCount: 178,
    start: 0,
    end: ELIGIBLE_CHARTS_PAGE_SIZE,
  });

  assert.deepEqual(getPagination(17_713, 177), {
    page: 177,
    pageCount: 178,
    start: 17_700,
    end: 17_713,
  });
});

test("clamps a stale page after filters reduce the collection", () => {
  assert.deepEqual(getPagination(25, 50), {
    page: 0,
    pageCount: 1,
    start: 0,
    end: 25,
  });
});

test("handles an empty collection", () => {
  assert.deepEqual(getPagination(0, 0), {
    page: 0,
    pageCount: 1,
    start: 0,
    end: 0,
  });
});
