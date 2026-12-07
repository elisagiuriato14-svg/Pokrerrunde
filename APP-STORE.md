# Pokerrunde als App veröffentlichen

Das Projekt ist mit [Capacitor](https://capacitorjs.com) als App für iPhone und Android vorbereitet. Die App zeigt dasselbe Spiel wie die Webseite (`www/`). Änderungen am Spiel gelten für Webseite und App.

## Was schon eingerichtet ist

- `ios/` und `android/`: die App-Projekte (App-Name «Pokerrunde», Kennung `app.pokerrunde.game`).
- App-Icon und Startbild für beide Plattformen (Quelle: `resources/`).
- Beitreten in der App: per Tischcode oder per Einladungslink.
  - App-Link: `pokerrunde://join/CODE` öffnet die App direkt am Tisch.
  - Web-Link: `https://elisagiuriato14-svg.github.io/Pokrerrunde/join/CODE` öffnet die Webseite. Wenn die App installiert ist und die Verknüpfung unten eingerichtet ist, öffnet er die App.
- «Freunde einladen» öffnet in der App das Teilen-Menü (WhatsApp, SMS usw.).
- Bei jedem Push baut GitHub automatisch eine Android-Testversion (Reiter «Actions», Datei `pokerrunde-android-test`).

## Was du noch brauchst

| | iPhone (App Store) | Android (Google Play) |
|---|---|---|
| Entwicklerkonto | Apple Developer Program, 99 USD pro Jahr | Google Play Console, einmalig 25 USD |
| Computer | Mac mit Xcode | beliebig, mit Android Studio |
| Prüfung | Apple prüft jede Version (1–3 Tage) | Google prüft, neue Konten müssen zuerst 14 Tage mit 12 Testern testen |

## Schritte

1. Repository auf den Computer holen, dann `npm install`.
2. `npm run sync` (überträgt `www/` in die App-Projekte).
3. iPhone: `npm run ios` öffnet Xcode. Dort unter «Signing & Capabilities» dein Team wählen, dann Product > Archive > Distribute.
4. Android: `npm run android` öffnet Android Studio. Build > Generate Signed App Bundle.

## Web-Links direkt in der App öffnen (später)

- Android: Datei `www/.well-known/assetlinks.json` mit dem SHA-256-Fingerabdruck deines Signaturschlüssels anlegen.
- iPhone: in Xcode «Associated Domains» mit `applinks:elisagiuriato14-svg.github.io/Pokrerrunde` hinzufügen und `www/.well-known/apple-app-site-association` mit deiner Team-ID anlegen.

Beides braucht die Daten aus deinen Entwicklerkonten. Claude kann die Dateien anlegen, sobald du sie hast.

## Hinweise zur Prüfung

- Poker nur mit Spielchips ist erlaubt, braucht aber die Altersfreigabe 17+ (Apple) bzw. die Angabe «simuliertes Glücksspiel» (Google).
- Apple lehnt Apps ab, die nur eine Webseite zeigen. Die Pokerrunde läuft vollständig in der App (Spiel ist eingebaut, kein Laden der Webseite), das hilft. Eine Datenschutzerklärung (URL) ist Pflicht.
