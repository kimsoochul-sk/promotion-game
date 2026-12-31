# The Domino Effect — where the data comes from

## Source

One source, one download: the **Bureau of Economic Analysis Input-Output accounts**, 2017 detail
level, from `AllTablesSUP.zip` at `apps.bea.gov`. Two sheets inside it are read.

| File | What it is | Used for |
|---|---|---|
| `IxI_TR_2017_PRO_DET.xlsx` | industry-by-industry **total requirements** — BEA's own published Leontief inverse, (I−A)⁻¹ | the whole network |
| `Use_SUT_Framework_2017_DET.xlsx` | the use table, millions of dollars | each industry's total output |

402 industries in the table; 401 survive (Customs duties has no output). $33.8 trillion of output,
$14.5 trillion of it bought and sold between industries.

## What is measured and what is modelled

**Measured:** every dollar flow. These are the national accounts, not an estimate of a supply chain.

**Modelled:** the spreading. Two standard, named methods, and the page says which one it is using.

- **Demand direction** — the Leontief inverse, which BEA publishes. If final demand for an
  industry falls by a dollar, how much output do its suppliers lose, through every round?
- **Supply direction** — the Ghosh inverse, its supply-driven counterpart. BEA does **not**
  publish this one; it is computed here from the same tables.

## The arithmetic, and the checks on it

```
A = I − T⁻¹          direct requirements, recovered from BEA's published inverse
Z = A·diag(x)        interindustry flows in dollars
B = diag(x)⁻¹·Z      allocation coefficients: the share of i's output that goes to j
G = (I − B)⁻¹        the Ghosh inverse
```

Three checks run in the build, and it stops if any fails:

1. **Round decomposition reproduces BEA.** Σₖ Aᵏ against BEA's published total-requirements
   table: worst cell **1.1 × 10⁻¹²**. This is the check that matters — it says the matrix the page
   propagates through really is the government's table.
2. **The sparse copy stays close.** The page ships links above 3 × 10⁻⁶ and runs 12 rounds.
   Against the full matrices that is off by at most **0.29%** in the demand direction and
   **1.50%** in the supply direction, and typically 0.05%. Both figures are on the page.
3. **No negative totals**, and the dropped coefficient mass is 0.01% on each side.

## Three limits the page states on its face

- **No clock.** This is where the economy settles, not what happens in week three.
- **No substitution.** If a supplier stops, the model stops its customers too. Real firms switch
  suppliers or run down inventory, so these are upper bounds, not forecasts.
- **Fixed recipes**, at their 2017 proportions.

## One data quirk worth knowing

Wholesale and retail industries appear as large buyers of goods they only distribute, because
that is where the sale is recorded. The biggest recorded buyer of semiconductors in the 2017
table is a drugs and sundries wholesaler, at **$26.2 billion** — verified against the raw use
table, not a parsing error. Those industries are flagged `distribution` in the data and in the
interface, and the share caption skips them when naming the hardest-hit producer.

## Rebuilding

```bash
pip install openpyxl numpy
curl -O "https://apps.bea.gov/industry/iTables%20Static%20Files/AllTablesSUP.zip"
python3 -I tools/build_data.py AllTablesSUP.zip data
```

About a minute. Output is `data/econ.json`, 2.5 MB: 401 industries with their sector, output and
published multipliers, plus 78,740 buy-side and 84,009 sell-side coefficients.
