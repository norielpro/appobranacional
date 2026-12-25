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

## Administrador local de noticias (Windows)

El panel de noticias se ejecuta únicamente en la computadora del administrador y escucha en `127.0.0.1`; no se publica en Internet ni se incluye dentro de la APK.

1. Instala Node.js LTS en Windows si todavía no está instalado.
2. Actualiza el clon local de este repositorio con `git pull`.
3. Abre la carpeta del proyecto y ejecuta `admin/Abrir administrador.bat`.
4. El panel se abrirá en `http://127.0.0.1:4179`.

Permite crear noticias, guardar borradores, editar, archivar y publicar. Las publicaciones se guardan dentro de `noticias.publicaciones` del JSON central. Para publicar, Git debe estar autenticado en Windows (por ejemplo, mediante Git Credential Manager o GitHub CLI). No se almacena ningún token en el proyecto. Los commits del panel llevan `[skip ci]` para no iniciar la compilación de la APK.

Los borradores se guardan localmente en el JSON del repositorio; para que aparezcan en la APK hay que usar **Publicar en GitHub**. Antes de publicar, el panel comprueba que no haya otros cambios pendientes en el repositorio.
