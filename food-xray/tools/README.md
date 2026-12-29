# Food X-Ray — where the data comes from

## Sources

| What | Source | Status |
|---|---|---|
| Product name, brand, category, serving size | USDA FoodData Central, branded foods (`food.csv`, `branded_food.csv`) | Label data supplied by the manufacturer |
| Ingredient statement | same, `branded_food.ingredients` | Label text, verbatim |
| Nutrients per 100 g | same, `food_nutrient.csv` | Label data |
| Category distributions | the same dataset, every US branded product in the category with a complete panel | Computed from label data |
| What an ingredient is for, and its role | `ingredients.py` in this folder | **Hand-built. Not label data, not a source.** |
| Molecular geometry | RDKit ETKDG + MMFF94, from the SMILES in `ingredients.py` | **Computed, not measured.** No crystal structures |

The USDA set was downloaded as the branded-foods CSV bundle from `fdc.nal.usda.gov`. Nothing is
fetched at page load; the two JSON files in `../data/` are the whole app.

PubChem was the first choice for measured 3D conformers and refused every request from the build
environment (`PUGREST.ServerBusy`), so geometry is generated locally and labelled as computed
everywhere it appears.

## What the pipeline does

1. **Select.** US branded products in 19 everyday categories, not discontinued, with an ingredient
   statement, from a list of 129 household brand names. 1.98 M rows in, ~82 K candidates out.
2. **Join nutrients.** Streams `food_nutrient.csv` (25.6 M rows) and keeps 12 nutrient ids.
3. **Drop impossible panels.** A product is dropped if fat + carbohydrate + protein exceeds 102 g
   per 100 g, if energy exceeds 902 kcal per 100 g (pure fat is ~884), or if the stated energy is
   more than 45% away from the Atwater estimate. 37 products failed this; one claimed 831 g of
   carbohydrate per 100 g. These are data-entry errors in the label record, not foods.
4. **Deduplicate and cap.** At most 14 products per brand, newest label record first, duplicate
   descriptions removed. 1,654 products survive.
5. **Parse the statement.** Strips the `INGREDIENTS:` prefix, splits on commas outside brackets,
   keeps bracketed sub-ingredients as children, separates a trailing `CONTAINS: MILK, SOY`
   allergen line, and detects the "contains 2% or less of" marker so everything after it is
   flagged as sub-2%.
6. **Name matching.** Exact match, then an alias table, then prefix stripping (`ORGANIC`,
   `UNBLEACHED`, …), then singular/plural. 69% of mentions land on a table entry. A further 15%
   get a role guessed from the name alone (anything ending in `OIL` is a fat), and those are
   marked `guess` so the app can say so.
7. **Build molecules.** RDKit reads each SMILES, and the build **refuses any entry whose computed
   formula does not match the published one** — that check caught a wrong folic acid SMILES.
   Then ETKDG embedding and MMFF94 optimisation, centred on the centroid.

## Rebuilding

```bash
python3 -m venv v && v/bin/pip install rdkit
curl -O https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_csv_2025-04-24.zip
v/bin/python -I tools/build_data.py FoodData_Central_branded_food_csv_2025-04-24.zip data
```

Takes about four minutes, nearly all of it streaming `food_nutrient.csv`. `data/context.json`
(category percentiles) is produced by the same scan in `context.py`.

## Limits worth stating out loud

- **No ingredient percentages.** US labels do not carry them. The order is real, the 2% line is
  real, and anything finer would be invented.
- **A label is a snapshot.** Each product shows the date its record was last updated. Recipes change.
- **The ingredient notes are formulation knowledge**, written by hand, covering ~165 common
  ingredients. Treat them as a knowledgeable summary, not as a citable source.
- **The molecules are plausible, not observed**, and many ingredients — cream, natural flavour,
  carrageenan — are mixtures or polymers with no single structure, so none is drawn.
- **Percentiles compare like with like, not with a guideline.** The 90th percentile for sugar
  means sweeter than nine in ten products of the same kind, nothing more.
