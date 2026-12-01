@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
rem ==========================================================
rem  ضغط المقتطفات التقيلة (أكبر من 10 ميجا) وإعادة رفعها بنفس الأسامي
rem  - بينزّل المقاطع الكبيرة بس من R2
rem  - بيضغطها: الضلع الصغير 720 بالكتير، H.264، صوت 96k، وتبدأ تشتغل قبل ما تتحمّل كلها
rem  - بيسيب أي مقطع الضغط مصغّرهوش
rem  - بيستنى موافقتك قبل ما يرفع
rem  تقدر توقفه بـ Ctrl+C وتشغّله تاني: اللي اتضغط مش بيتضغط تاني
rem ==========================================================

set "RCLONE=C:\rclone\rclone.exe"
set "FFMPEG=ffmpeg"
where ffmpeg >nul 2>nul || set "FFMPEG=C:\tools\ffmpeg.exe"
set "WORK=%~dp0clips-compress"
set "IN=%WORK%\in"
set "OUT=%WORK%\out"
if not exist "%IN%" mkdir "%IN%"
if not exist "%OUT%" mkdir "%OUT%"

if not exist "%RCLONE%" (
  echo مش لاقي rclone في %RCLONE%
  pause & exit /b 1
)

echo.
echo [1/3] تنزيل المقاطع الأكبر من 10 ميجا...
"%RCLONE%" copy r2:audio/clips "%IN%" --include "*.mp4" --min-size 10M --progress --s3-no-check-bucket
if errorlevel 1 (
  echo التنزيل فشل. اتأكد من النت ومن إعداد rclone.
  pause & exit /b 1
)

echo.
echo [2/3] الضغط...
set /a DONE=0, SKIP=0, FAIL=0
for %%F in ("%IN%\*.mp4") do (
  if not exist "%OUT%\%%~nxF" (
    echo   %%~nxF
    "%FFMPEG%" -hide_banner -loglevel error -y -i "%%F" -vf "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'" -c:v libx264 -preset veryfast -crf 26 -c:a aac -b:a 96k -movflags +faststart "%OUT%\%%~nxF"
  )
  if exist "%OUT%\%%~nxF" (
    set "OLD=%%~zF"
    for %%B in ("%OUT%\%%~nxF") do set "NEW=%%~zB"
    if !NEW! GEQ !OLD! (
      del "%OUT%\%%~nxF"
      echo     ^(اتساب: الضغط مصغّرهوش^)
      set /a SKIP+=1
    ) else (
      set /a DONE+=1
    )
  ) else (
    echo     ^(فشل الضغط^)
    set /a FAIL+=1
  )
)

echo.
echo اتضغط: !DONE!   اتساب: !SKIP!   فشل: !FAIL!
echo الملفات المضغوطة في: %OUT%
echo افتح كام واحد منهم واتأكد إن شكلهم كويس قبل ما ترفع.
echo.
choice /c YN /m "[3/3] ارفعهم على R2 مكان القدام؟"
if errorlevel 2 (
  echo ما اترفعش حاجة. تقدر تشغّل الملف تاني بعدين.
  pause & exit /b 0
)

"%RCLONE%" copy "%OUT%" r2:audio/clips --include "*.mp4" --progress --s3-no-check-bucket
if errorlevel 1 (
  echo الرفع فشل في النص. شغّل الملف تاني وهيكمّل.
  pause & exit /b 1
)

echo.
echo خلاص. افتكر تعمل Purge للكاش من Cloudflare عشان الزوار ياخدوا النسخ الجديدة.
pause
