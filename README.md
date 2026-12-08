# Marea: mi agenda personal

Todo es gratis. Unos 10 minutos en total.

## 1. Crear el sitio donde vivirá la app (1 min)
1. Entra en https://github.com/new con tu cuenta.
2. Nombre del repositorio: **marea**
3. Marca **Public** (el código es público; tus tareas NO van ahí).
4. Pulsa **Create repository** y dime "hecho".

Yo subo la app y la activo. Quedará en:
https://garciasanchezpaula999-netizen.github.io/marea/

## 2. Sincronizar móvil y ordenador (5 min)
1. Entra en https://supabase.com y crea una cuenta gratis (puedes usar "Continue with GitHub").
2. **New project**, nombre "marea", región Europa (Frankfurt o París). Apunta la contraseña de la base de datos en algún sitio.
3. Menú izquierdo, **SQL Editor**, pega el contenido del archivo `supabase.sql` y pulsa **Run**.
4. Menú **Authentication**, **Users**, **Add user**, **Create new user**: tu email y una contraseña. Marca **Auto Confirm User**.
5. Menú **Project Settings**, **API**: copia la **Project URL** y la clave **anon public**.
6. Abre Marea, toca **Sincronizar** y pega esos datos con tu email y contraseña. Hazlo una vez en el móvil y otra en el ordenador.

No hace falta que me pases nada de esto.

## 3. Instalarla
- **iPhone**: abre la dirección en Safari, Compartir, **Añadir a pantalla de inicio**. Se abre a pantalla completa, sin Claude.
- **Ordenador (Windows)**: ábrela en Chrome o Edge y pulsa el icono de instalar en la barra de direcciones.

## 4. Widget del iPhone
1. Instala **Scriptable** (gratis) desde la App Store.
2. Abre Scriptable, pulsa **+**, pega el contenido de `widget-scriptable.js` y rellena arriba tu URL, anon key, email y contraseña.
3. Ejecútalo una vez (botón ▶) y acepta los permisos de notificaciones.
4. Mantén pulsada la pantalla de inicio, **+**, **Scriptable**, elige el tamaño, y en el widget elige tu script.

El widget muestra las tareas que te quedan hoy y te avisa a las 9:00, dos días antes de cada fecha límite.
