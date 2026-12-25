param([switch]$Dev)
# Rasterize the Atlas orbital A at Windows shell sizes.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore,WindowsBase
function New-AtlasGradient($a,$b,$angle) {
    [Windows.Media.LinearGradientBrush]::new([Windows.Media.ColorConverter]::ConvertFromString($a),[Windows.Media.ColorConverter]::ConvertFromString($b),[double]$angle)
}
$tile=New-AtlasGradient '#00968C' '#002D33' 63
$tile.GradientStops.Add([Windows.Media.GradientStop]::new([Windows.Media.ColorConverter]::ConvertFromString('#005757'),0.55))
if ($Dev) { $tile=New-AtlasGradient '#8054C8' '#311F58' 65 }
$ring=New-AtlasGradient '#99FFFF' '#00F5FA' 15
$letter=[Windows.Media.Geometry]::Parse('M85 302 L184 103 C191 87 209 87 217 103 L318 302 H269 L200 142 L131 302 Z')
$orbit=[Windows.Media.Geometry]::Parse('M119 208 C20 277 108 286 246 227 C320 195 358 159 264 163 C375 131 361 190 252 238 C92 309 -30 284 119 208 Z')
$sizes=16,20,24,32,40,48,64,96,128,256
$writer=[IO.BinaryWriter]::new([IO.MemoryStream]::new())
$writer.Write([int16]0); $writer.Write([int16]1); $writer.Write([int16]$sizes.Count)
$offset=6+16*$sizes.Count
$frames=foreach ($n in $sizes) {
    $v=[Windows.Media.DrawingVisual]::new()
    $d=$v.RenderOpen()
    $d.DrawRoundedRectangle($tile,$null,[Windows.Rect]::new(0,0,400,400),84,84)
    $d.DrawGeometry([Windows.Media.Brushes]::White,$null,$letter)
    $d.PushClip($letter)
    $d.DrawGeometry($null,[Windows.Media.Pen]::new($tile,4),$orbit)
    $d.Pop()
    $d.DrawGeometry($ring,$null,$orbit)
    $d.DrawEllipse($ring,$null,[Windows.Point]::new(332,172),21,21)
    if ($Dev) {
        $d.DrawRoundedRectangle([Windows.Media.Brushes]::Gold,$null,[Windows.Rect]::new(172,287,219,101),28,28)
        $label=[Windows.Media.FormattedText]::new('DEV',[Globalization.CultureInfo]::InvariantCulture,[Windows.FlowDirection]::LeftToRight,[Windows.Media.Typeface]::new('Arial Black'),76,[Windows.Media.Brushes]::MidnightBlue)
        $d.DrawText($label,[Windows.Point]::new((281-$label.Width/2),(337-$label.Height/2)))
    }
    $d.Close()
    $bitmap=[Windows.Media.Imaging.RenderTargetBitmap]::new($n,$n,$n*0.24,$n*0.24,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($v)
    $png=[Windows.Media.Imaging.PngBitmapEncoder]::new()
    $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream=[IO.MemoryStream]::new()
    $png.Save($stream)
    $writer.Write([byte]($n%256)); $writer.Write([byte]($n%256)); $writer.Write([int16]0)
    $writer.Write([int16]1); $writer.Write([int16]32); $writer.Write([int]$stream.Length); $writer.Write([int]$offset)
    $offset+=$stream.Length
    ,$stream.ToArray()
}
foreach ($frame in $frames) { $writer.Write([byte[]]$frame) }
if ($Dev) {
    [IO.File]::WriteAllBytes("$PSScriptRoot/../../bin/dev.ico",$writer.BaseStream.ToArray())
    $writer.Dispose()
    return
}
[IO.File]::WriteAllBytes("$PSScriptRoot/icon.ico",$writer.BaseStream.ToArray())
[IO.File]::WriteAllBytes("$PSScriptRoot/icon.png",$frames[-1])
$writer.Dispose()

