$taskRoot = $PSScriptRoot
$taskListener = Get-NetTCPConnection -LocalPort 3308 -State Listen -ErrorAction SilentlyContinue
if (!$taskListener) {
  Start-Process -FilePath 'C:\Users\95383\Documents\packgets\mysql\bin\mysqld.exe' -ArgumentList '--no-defaults',"--basedir=C:/Users/95383/Documents/packgets/mysql",("--datadir=" + ($taskRoot.Replace('\','/')) + '/.mysql/data'),'--port=3308','--bind-address=127.0.0.1','--mysqlx=OFF',("--log-error=" + ($taskRoot.Replace('\','/')) + '/.mysql/mysql.err') -WindowStyle Hidden
}
