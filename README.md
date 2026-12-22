# Operace: Vánoční útěk

Česká adventura pro jednoho hráče. Vše běží v prohlížeči. Hra nepotřebuje účet ani připojení k databázi. Písma se načítají ze sestavení.

## Spuštění a kontrola

Použijte Node.js 24 a npm. V adresáři projektu spusťte `npm ci` a pak `npm run dev`. Otevřete adresu vypsanou v terminálu.

- `npm test` ověří herní pravidla, obnovování stavu, čas a konfiguraci vstupenek.
- `npm run build` provede kontrolu TypeScriptu a sestaví statický web do `dist/`.
- `npm run preview` spustí místní náhled sestavení. Stránku otevírejte přes HTTP.
- `npm run test:browser` po sestavení projde hru z podadresáře na místním serveru v nainstalovaném Google Chrome. Provede také oddělené testy vstupenek se simulovanou odpovědí Disku. Volitelná proměnná `SHOTS` je cesta k existující složce pro snímky mimo veřejný web.

Postup se ukládá pro daný prohlížeč a adresu serveru do `vanocni-utek:v1`. Návrat po finále otevře odměnu. Pro vymazání této hry zvolte **Nabídka → Začít znovu → Ano, začít znovu**. Náhled a vývojový server na různých portech mají oddělené úložiště.

## Vstupenky

Upravte pouze [src/data/gift.json](src/data/gift.json). Do `ticketsUrl` vložte původní odkaz ke sdílení obou vstupenek na https://drive.google.com/ včetně cesty. Do `date` a `venue` doplňte čitelné datum s časem a místo. Zachovejte uvozovky. Po změně znovu sestavte web. Prázdný termín i místo mají samostatnou náhradní hodnotu. Při chybějícím či nepodporovaném odkazu se zobrazí osobní předání.

**Odkaz, odpovědi a kódy jsou zjistitelné ze statického webu.** Na Disku omezte přístup pouze na sebe a Markův účet. PDF, čárové kódy a přístupové údaje ponechte mimo projekt. Ověřte otevření obou vstupenek v Markově účtu a zamítnutí pro nepřihlášeného uživatele. Vyzkoušejte i návrat do původní záložky hry.

## Pozdější zveřejnění a kartička

Vite používá relativní základ `./`, takže sestavení funguje i v podsložce. Na GitHubu nastavte v **Settings → Pages → Source** volbu **GitHub Actions**. Až budete chtít web zveřejnit, zvolte **Actions → GitHub Pages → Run workflow** na správné větvi. Workflow se spouští pouze ručně a odesílá jen `dist/`. Obsah zdrojového repozitáře může prozradit překvapení, zvažte jeho viditelnost.

Po ověření výsledné adresy hry včetně koncového lomítka a cesty projektu vytvořte QR pro tuto adresu. Otevřete [karticka.html](karticka.html) v editoru a komentář uvnitř `div` nahraďte značkou `<img src="qr.png" alt="QR">`. Soubor s bílým okrajem umístěte vedle kartičky. Případně nalepte vytištěný kód do vyhrazeného čtverce 38 × 38 mm. Vytiskněte černobíle na A4 při 100 % bez záhlaví a zápatí. Otestujte načtení z papíru telefonem. QR má otevřít obvinění. Pokyny k přípravě místnosti a pokyny pro kapitánku jsou v části 6 souboru CODEX.md. Před předáním resetujte případnou rozehranou hru na hráčově zařízení.
