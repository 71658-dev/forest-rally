# 27 號賽車原始檔

遊戲裡的賽車由這裡的模型減面、烘焙而成。車上的品牌與人名皆為虛構。

| 檔案 | 內容 |
|---|---|
| `rally_car_27.blend` | Blender 5.3 原始檔，貼圖已包在檔案內 |
| `rally_car_27_light.glb` | 精簡模型，約 84 萬個三角形 |
| `rally_car_27.glb.zip` | 完整模型，約 350 萬個三角形。解壓縮後約 200 MB，超過 GitHub 單檔 100 MB 的上限，所以用壓縮檔 |
| `renders/` | 完成圖 |
| `source/` | 建模用的 Python 程式、零件與貼圖。程式裡的路徑固定為 `/tmp/w`，要重建請先把 `source/` 的內容放到那裡，再依序執行 `body.py`、`car.py`、`show.py` |

遊戲裡的角落陰影、板件接縫與螺絲，由 `tools/blender/car.py` 依 `source/body.py` 切開板件的位置算出。
