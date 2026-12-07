# Pokerrunde

Texas Hold'em für 2 bis 8 Freunde im Browser. Nur Spielchips, kein echtes Geld.

- `www/`: das Spiel. `index.html` (Oberfläche, Lobby, Verbindung), `engine.js` (Spielregeln, läuft auch in `node`), `peerjs.min.js` (PeerJS 1.5.4), `turn-config.js` (optionaler Relay-Server).
- `ios/`, `android/`, `capacitor.config.json`: die App-Version, siehe [APP-STORE.md](APP-STORE.md).

Wer einen Tisch eröffnet, ist Geber und muss die Seite offen lassen. Die anderen treten über den Einladungslink bei.
Jeder Push auf `main` wird von Netlify automatisch veröffentlicht (Ordner `www`). Einladungslinks haben die Form `/join/CODE`.
