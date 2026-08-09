# UltraStar Deluxe support

## Import contract

The importer expects one directory containing:

- `result.csv`, using `~` as the delimiter and the columns `Title`, `Artist`,
  `CreatorName`, `Year`, `Language`, `Genre`, `Duration`, `Hash`, and `Duet`;
- `Miniatury/<HASH>.jpg` cover images.

Run the importer from the repository root:

```sh
yarn import:ultrastar path/to/export ultrastar
```

The command generates `src/songs/ultrastar.json`, copies matching covers to
`src/assets/jackets/ultrastar/ultrastar`, and writes
`ultrastar-import-report.json` next to the source CSV. The report includes
duplicate hashes, exact duplicate song records, incomplete records, damaged
text, missing covers, and orphan covers.

Re-running the command updates and adds records without deleting older cover
files. Pass `--prune` only when the exported library is authoritative and stale
covers should be removed:

```sh
yarn import:ultrastar path/to/export ultrastar --prune
```

Saved pools use the exported 32-character hash as their stable song ID. Songs
with different vocal modes or any other exported metadata remain separate
records. Only complete records that match in every exported field except the
hash are collapsed as exact copies, using the lexicographically smallest hash
as their stable ID. When an update removes a hash, the pool editor reports the
missing membership instead of silently assigning another song.

The export exposes vocal mode only as the binary `Duet` field. Cards therefore
show either `SOLO` or `DUET`; trio and larger multi-singer variants cannot be
identified separately without an additional source column. The terms `solo`,
`duet`, and `multi` are included in search metadata so vocal modes can be used
when building saved pools and weighted buckets.

The pool editor and pocket-pick search also recognize Polish forms such as
`duety` and `duetów`, and allow combined queries such as
`Bring Me to Life duet` or `polskie duety`. Card, pool, and pocket-pick results
share the same `SOLO/DUET · year · language` presentation. CSV exports append
the stable song ID, vocal mode, year, language, genre, and duration; exports of
drawn sets resolve pocket-pick replacements, including player-pick
placeholders, to the songs currently visible on the cards.

## Drawing modes

UltraStar provides three drawing modes:

- **Standard** draws uniformly from the entire catalog.
- **Saved pool** draws uniformly without replacement from a named list.
- **Manual weighted buckets** draws from user-assigned groups. Bucket values
  are weights. With **Force expected distribution** enabled, weights are
  converted into exact integer quotas for the requested draw size; without it,
  they control bucket probability.

Profiles are saved automatically in the browser. Saving the main draw settings
also embeds the active profile in the exported version 2 settings file, which
can be used as a portable backup.
