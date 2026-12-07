# Pokerrunde

Texas Hold'em für 2 bis 8 Freunde im Browser. Nur Spielchips, kein echtes Geld.

- `index.html`: das Spiel (Oberfläche, Lobby, Verbindung). Lädt `engine.js`.
- `engine.js`: die Spielregeln (läuft auch in `node` für Tests).
- `peerjs.min.js`: PeerJS 1.5.4 für die direkte Verbindung zwischen den Geräten.

Wer einen Tisch eröffnet, ist Geber und muss die Seite offen lassen. Die anderen treten über den Einladungslink bei.
Jeder Push auf `main` wird von Netlify automatisch veröffentlicht.
