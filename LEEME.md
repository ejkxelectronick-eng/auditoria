# Auditoria de Equipos UTESA

Un navegador no puede leer la MAC, el procesador exacto, los DIMM, los discos ni el tamano del monitor.
Por eso el sistema tiene tres partes: recolector (Windows 10/11), PWA y Apps Script.

## 1. Apps Script
1. Abra su proyecto: https://script.google.com/home/projects/16QaCBsamFQ-nw9vmdQUn61LGZv6tbWK_F3ZdAiEAypld2UUAerKjzEdk/edit
2. Reemplace el contenido de Codigo.gs por apps-script/Codigo.gs.
3. Cambie TOKEN por una clave propia (larga, sin espacios).
4. Seleccione la funcion `configurar`, pulse Ejecutar y autorice.
5. Implementar > Nueva implementacion > Aplicacion web. Ejecutar como: Yo. Acceso: Cualquier usuario.
6. Copie la URL que termina en /exec.

Si cambia el codigo luego: Implementar > Gestionar implementaciones > Editar > Nueva version (conserva la URL).
El archivo appsscript.json es opcional (muestra la configuracion equivalente).

## 2. Publicar la PWA (requiere HTTPS)
1. En pwa/config.js pegue la URL /exec y la misma clave.
2. GitHub Pages: cree el repositorio `auditoria-utesa`, suba el CONTENIDO de la carpeta pwa/,
   y active Settings > Pages > Deploy from a branch > main / root.
   (Tambien sirve Netlify, Firebase Hosting o un servidor HTTPS institucional.)

## 3. Recolector
En recolector/config.json ponga PWA_URL (la direccion publicada, terminada en /), API_URL y TOKEN.

## En cada computadora
1. Abra la PWA en Edge o Chrome (el navegador predeterminado), pulse Instalar y elija el recinto (solo la primera vez).
2. Ejecute recolector/auditar.bat. Se abre la aplicacion con los datos.
3. Elija tipo de monitor, escriba la ubicacion y pulse Guardar.
4. Opcional: programar-semanal.bat para auditar cada semana sin intervencion.
   Se instala para el usuario actual y corre cuando ese usuario tiene la sesion iniciada.

## Que queda en la hoja
- Primera pestana: una fila por equipo (identificado por MAC), siempre con el ultimo estado.
- Pestana HISTORIAL: altas y cada cambio (RAM, disco, monitor, ubicacion...) con valor anterior y nuevo.
- La columna "MOTINOR DIMENSIONES" se reconoce igual; puede corregirla a "MONITOR DIMENSIONES".

## Limitaciones
- LED/LCD/IPS no lo informa Windows de forma fiable: se elige en la aplicacion.
- Algunos monitores, proyectores o maquinas virtuales no informan tamano; se escribe a mano.
- Si la tecnologia del disco sale vacia, pruebe ejecutar auditar.bat como administrador o escribala.
- El recinto se guarda en el navegador: borrar los datos del sitio, usar otro navegador u otro usuario
  de Windows hara que se pregunte de nuevo.
- La clave (TOKEN) viaja en archivos que un usuario podria leer: evita envios casuales, no es seguridad fuerte.
- Antivirus o politicas institucionales pueden bloquear scripts de PowerShell; coordine con TI.

## Solucion de problemas
- Probar solo la lectura: powershell -ExecutionPolicy Bypass -File recolector.ps1 -SoloLeer
- Registro de la auditoria semanal: %LOCALAPPDATA%\AuditoriaUTESA\auditoria.log
