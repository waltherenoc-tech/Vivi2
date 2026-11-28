# Vivi2 en App Store y Google Play

Las apps de Vivi2 para iPhone y Android cargan tu sitio en Vercel. Cada vez que publicas
cambios en la web, las apps los reciben solas. Solo necesitas una nueva versión en las tiendas
si cambias el ícono, el nombre o algo nativo.

Las carpetas `android/` e `ios/` ya están creadas en el proyecto, con el ícono y la pantalla
de inicio de Vivi2.

## Antes de empezar

1. Tu sitio debe estar publicado (por ejemplo `https://vivi2.app`).
2. En tu computadora, dentro de la carpeta del proyecto:
   ```bash
   npm install
   CAP_SERVER_URL=https://tu-dominio npx cap sync
   ```
   (En Windows PowerShell: `$env:CAP_SERVER_URL="https://tu-dominio"; npx cap sync`)

## Google Play (Android)

1. Instala **Android Studio** (gratis).
2. Abre el proyecto con `npm run cap:android`.
3. En Android Studio: **Build → Generate Signed App Bundle → Android App Bundle**.
   Crea una llave (keystore) nueva y **guárdala en un lugar seguro**: la necesitarás para cada actualización.
4. Crea tu cuenta en **Google Play Console** (pago único de $25).
5. Crea la app "Vivi2", sube el archivo `.aab`, completa la ficha (descripción, capturas,
   política de privacidad: `https://tu-dominio/privacy`) y envíala a revisión.

## App Store (iPhone / iPad)

1. Necesitas una **Mac** con **Xcode** y una cuenta de **Apple Developer** ($99 al año).
2. Abre el proyecto con `npm run cap:ios`.
3. En Xcode: selecciona el target **App** → **Signing & Capabilities** → elige tu equipo (Team).
4. Para notificaciones push en el iPhone, agrega la capacidad **Push Notifications**.
5. **Product → Archive** → **Distribute App** → **App Store Connect**.
6. En **App Store Connect** crea la app, completa la ficha y envíala a revisión.

## Importante: pagos dentro de las apps

Apple y Google exigen que los productos digitales que se compran **dentro** de sus apps usen
su propio sistema de cobro. Por eso, en las apps de las tiendas Vivi2 **oculta** los botones de
Stripe (Premium, membresías y propinas). Quien ya pagó en la web ve todo desbloqueado en la app,
porque es la misma cuenta.

Si más adelante quieres vender Premium dentro de la app, se puede agregar la compra nativa
de Apple y Google (In-App Purchase) como una fase aparte.

## Consejos para que aprueben la app

- Apple rechaza apps que son "solo un sitio web". Vivi2 tiene funciones propias de app
  (videos guardados sin internet, notificaciones, modo audio, transmisiones), menciónalas en
  las notas para el revisor.
- Da una cuenta de prueba al revisor (usuario y contraseña) en las notas de la revisión.
- Las reglas de contenido y el botón de reportar ya están en la app (`/guidelines`), algo que
  las tiendas piden para apps donde los usuarios suben contenido.
