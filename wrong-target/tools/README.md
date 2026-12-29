# How the data for "The wrong target" was built

Everything in `data/kinases.json` is measured from public X-ray structures. Nothing is modelled,
docked or predicted.

## Sources

| What | Where |
|---|---|
| Structures | Protein Data Bank, public snapshot of **1 January 2025** (`pdbsnapshots.s3.us-west-2.amazonaws.com/20250101/`) |
| Entry index, source organism, experiment type | the same snapshot's `derived_data/index/` files |
| Gene names, protein names, canonical sequences | UniProtKB REST API |

## Steps

1. **Find the kinases.** Every protein chain in the snapshot's sequence file is scanned for the
   catalytic machinery of a protein kinase domain, in order: a glycine-rich loop (`G.G..G`), a
   catalytic loop (`[HY][RCG]D[LIVMFTA][KRASQ]` — the HRD of most kinases, the YRD of the AGC
   family) and a DFG motif 8 to 45 residues later. Human X-ray structures at 3.0 Å or better are
   kept: 629 distinct kinase domain sequences. The best three entries per sequence are downloaded
   (1,182 files, 155 MB) so that one bad file does not lose a protein.

2. **Pick one structure per protein.** Chains are grouped by UniProt accession, not by name, so an
   old entry name and a current one do not become two proteins. Within a protein the structure is
   chosen by: has a drug-sized molecule in the ATP site, then fewest differences from the canonical
   human sequence (so a wild-type structure beats a resistance mutant such as EGFR T790M), then
   resolution.

3. **Find the ATP-site ligand.** The largest non-solvent group of at least 14 atoms sitting within
   6 Å of both the glycine-rich loop and the hinge region.

4. **Define the pocket once.** On the reference kinase — the highest-resolution structure whose
   ATP-site ligand has at least 22 atoms — every residue with an atom within 5 Å of that ligand.
   That gives 27 positions. The reference is EPHA2, PDB 6Q7D at 0.98 Å.

5. **Map every other kinase onto it.** Catalytic domains are aligned to the reference domain
   (Needleman-Wunsch, BLOSUM62), domain against domain so that other domains in the chain — SH2 and
   SH3 in the SRC family, the PH domain in AKT — cannot capture the alignment. Each pocket is then
   superposed on the reference pocket (Kabsch). A position whose backbone still lands more than 6 Å
   from the reference residue is not a correspondence: it is dropped, and a kinase keeping fewer
   than 60% of the positions is left out altogether. 213 kinases survive.

6. **Name the positions.** The hinge is the residues whose backbone N or O sits within 3.4 Å of the
   bound molecule; the gatekeeper is three residues ahead of the first of them; the rest come from
   the motifs of step 1. The build prints what the gatekeeper column holds as a check, and it must
   read T315 in ABL1, T790 in EGFR, T670 in KIT and F80 in CDK2.

7. **Compare.** Identity is the share of shared positions holding the same amino acid. Shape
   difference is the RMSD after superposition, computed over the positions still within 4 Å of each
   other after fitting, with that count reported alongside. The map of the whole family is classical
   multidimensional scaling on 1 − identity.

## Rebuilding

```bash
python3 build_data.py <dir of gzipped PDB files> ../data/kinases.json ../data/names.json
python3 fetch_names.py ../data/kinases.json ../data/names.json   # refresh names from UniProt
```

Needs numpy. The build takes about 45 seconds over 1,182 structures.

## What it cannot tell you

Pocket shape is not binding. Flexibility, water, protonation, the DFG-in and DFG-out states and
everything outside the pocket all matter and none of them are here. This is a ranked list of
look-alikes worth checking, not a prediction, and no substitute for a selectivity panel.
