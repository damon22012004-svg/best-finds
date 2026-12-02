# Litbuy Best Finds / USFans Best Finds

- **Webseite:** Ordner `docs/` (Litbuy unter `/`, USFans unter `/usfans/`)
- **Produkte:** werden jeden Tag automatisch von `import.mjs` geholt (GitHub Actions → „Produkte aktualisieren“)
- **Einstellungen:** `config.json` – Codes, Yupoo-Verkäufer, Google-Sheets, Ausschlüsse (z. B. Jordan 1)

Import von Hand starten: Reiter **Actions** → „Produkte aktualisieren“ → **Run workflow**.

## Neu (Dez 2026)
- **Creator-Seiten:** `docs/data/creators.json` (Name, Slug, Promo-Code, Litbuy-Invite-Code, USFans-Code, Picks, Outfits). `node creators.mjs` baut daraus `docs/<slug>/` – läuft auch beim täglichen Import.
- **Outfits:** `docs/data/outfits.json` (Titel, Beschreibung, Produkt-IDs).
- **Handkorrekturen:** `fixes.json` (Kategorie, Name, ausblenden pro Produkt-ID) – wird nach jedem Import von `postprocess.mjs` angewendet. Dort werden auch Platzhalter-Bilder und Produkte ohne Preis ausgeblendet.
- **Beliebt / Klick-Zählung:** Die Seite schickt Klicks an `SITE.track`, sobald ein Zähl-Endpunkt eingetragen ist; `docs/data/popular.json` (Liste von Produkt-IDs) füllt den Bereich „Beliebt“.
- **Yupoo-Bilder:** Verkäufer mit `"yupooImages": true` in `config.json` (HuskyReps, TopHotFashion) bekommen keine Litbuy-/Weidian-Bilder (dort zensiert). Die Action „Yupoo-Bilder“ (`yupoo-images.mjs`) läuft nach jedem Import, schaut sich die Fotos im Yupoo-Album an und nimmt per Bilderkennung das beste Produktfoto (keine Größentabellen, Nummern-Kacheln oder Banner). Weitere Verkäufer: einfach `"yupooImages": true` dazuschreiben.
