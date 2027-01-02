# Data licence

The place files in this folder (`t/`, `sleep.json`, `index.json`) are a derivative database of OpenStreetMap
and Overture Maps data. They are made available under the
[Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Credit: © OpenStreetMap contributors, Overture Maps Foundation. Parts from the Overture places theme are
also covered by [CDLA-Permissive-2.0](https://cdla.dev/permissive-2-0/).

The `_reg` tag on some places holds a register number and category from official tourism registers: Registro de
Turismo de Andalucía (OpenRTA, © Junta de Andalucía, CC BY 4.0), the campings list of the Comunitat Valenciana
(© Generalitat Valenciana, CC BY 4.0) and Registo Nacional de Turismo (© Turismo de Portugal, via dados.gov.pt).

The `_list` tag names the municipality or tourist board whose own page lists a motorhome place, with the page and the
day we read it (`tools/listed.json`): facts only, a name, a position and what is there.

`countries.json` is Natural Earth (public domain) via world-atlas; its `fix` list (`tools/borders.py`) gives the country of places near a
border by the exact borders of Overture Maps divisions (© OpenStreetMap contributors, ODbL 1.0). Traveller checks are in `open/` (ODbL 1.0).
