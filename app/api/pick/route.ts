import { execFile } from "node:child_process";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST() {
  const p = process.platform;
  const [cmd, args]: [string, string[]] = p === "win32"
    ? ["powershell", ["-NoProfile", "-STA", "-Command", "Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description='Select project folder'; $top=New-Object System.Windows.Forms.Form; $top.TopMost=$true; if($f.ShowDialog($top) -eq 'OK'){Write-Output $f.SelectedPath}"]]
    : p === "darwin" ? ["osascript", ["-e", 'POSIX path of (choose folder with prompt "Select project folder")']]
    : ["zenity", ["--file-selection", "--directory"]];
  return new Promise<Response>((res) => execFile(cmd, args, { timeout: 120000 }, (err, out) => {
    const sel = (out ?? "").trim().replace(/(.)[\\/]$/, "$1");
    res(Response.json(err || !sel ? { error: "No folder selected. You can paste the path instead." } : { path: sel }));
  }));
}
