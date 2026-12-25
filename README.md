# Grill Sense

焼肉のタイマーと、カメラによる表面の焼き色の推定を行うWebアプリです。AIはスマホのブラウザ内で動き、カメラの画像は外部に送信しません。

**中心温度や食べてよいかどうかは判断できません。** 中心温度計で確認してください。

## 使い方

1. 肉の種類と部位を選んで「網にのせる」
2. 「カメラを起動」を押し、カメラを許可する
3. 「網の上」で肉を選び、映像の対応する枠をタップする

初回だけ約20MBを読み込みます。その後は圏外でも使えます。

## 使用しているもの

- AIモデルと見本画像：[YakinikuAI](https://github.com/TaiweiCiou1102/YakinikuAI)（TaiweiCiou1102）。このリポジトリには含めず、作者の公開元から実行時に読み込みます。モデルは Ultralytics YOLO11n をもとに学習されたもので、ファイルには AGPL-3.0 と記録されています。
- AIの実行：[ONNX Runtime Web](https://github.com/microsoft/onnxruntime)（MIT License）

## ライセンス

このリポジトリのソースコードは AGPL-3.0 です（LICENSE を参照）。
