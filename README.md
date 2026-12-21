# Biblia Abierta Cuba

Aplicación Android basada en **HTML, Tailwind CSS, JavaScript y Capacitor**.

## Tecnología
- HTML y Tailwind CSS para la interfaz adaptable.
- JavaScript para navegación, datos, contactos y sincronización.
- Capacitor 6 para empaquetar la aplicación como APK Android.
- GitHub Actions para generar automáticamente la APK.

## Compatibilidad
- Android 8.0 (API 26) o superior.
- Identificador: `com.norielpro.appobranacional`.
- Se conserva el icono oficial guardado en `android_res/mipmap-xxxhdpi/ic_launcher.png`; durante la compilación se generan sus tamaños para Android.

## Datos
La aplicación consulta el JSON central:
https://raw.githubusercontent.com/norielpro/appobranacional/main/data/biblia_abierta_cuba_datos_demo.json

Los contactos se solicitan únicamente después de introducir la clave configurada en el JSON. Si no hay conexión, se utiliza la última copia de datos guardada, cuando exista. Nunca se presentan los contactos de demostración del JSON como contactos reales.

**Privacidad:** la clave alojada en un JSON público solo ofrece un bloqueo básico de interfaz; no protege los datos frente a alguien que inspeccione el archivo o la aplicación.

## Compilación
GitHub Actions compila la APK en cada push a `main`. El archivo se publica como artifact de la ejecución.
