# Motorway Parts & Supplier Lookup

Responsive trainee lookup website generated from `Motorway_Product_Group_Brand_Supplier_Matrix.xlsx`.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The current workbook contains product groups, brands, and supplier codes but no part-number field. The data model includes `partNumbers` arrays so future catalogue exports can add part-number search without changing the interface.

## GitHub Pages

The included workflow builds and deploys the website whenever `main` is updated. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.
