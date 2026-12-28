// Sets the project up when it is opened for the first time, imports the pictures the way the shaders expect them, and builds the APK:
// menu 林道拉力賽 > 建立 APK, or from the command line with -executeMethod Rally.Setup.Apk
using System; using System.IO; using System.Linq; using UnityEditor; using UnityEditor.Build; using UnityEditor.Build.Reporting; using UnityEditor.SceneManagement; using UnityEngine; using UnityEngine.Rendering;

namespace Rally
{
    public sealed class Pictures : AssetPostprocessor
    {
        void OnPreprocessTexture()
        {
            if (!assetPath.StartsWith("Assets/Resources/Pictures/")) return; var t = (TextureImporter)assetImporter; string n = Path.GetFileNameWithoutExtension(assetPath); bool sky = n == "sky_dusk", raw = sky || n == "carpaint_r" || n.EndsWith("_n") || n.EndsWith("_n_s"), card = n.EndsWith("_s") && n != "carpaint_s";
            t.textureType = TextureImporterType.Default; t.sRGBTexture = !raw; t.npotScale = TextureImporterNPOTScale.None; t.mipmapEnabled = true; t.streamingMipmaps = false; t.isReadable = false; t.alphaIsTransparency = false; t.wrapMode = card ? TextureWrapMode.Clamp : TextureWrapMode.Repeat; if (n == "hills") t.wrapModeU = TextureWrapMode.Mirror; if (sky || n == "hills") t.wrapModeV = TextureWrapMode.Clamp; t.filterMode = FilterMode.Trilinear; t.anisoLevel = card || raw ? 1 : 2; t.maxTextureSize = 4096; t.textureCompression = TextureImporterCompression.CompressedHQ;
            t.SetPlatformTextureSettings(new TextureImporterPlatformSettings { name = "Android", overridden = true, maxTextureSize = 4096, format = TextureImporterFormat.ASTC_4x4 });
        }
    }

    public static class Setup
    {
        const string SCENE = "Assets/Main.unity", GRASS = "Assets/Resources/Grass.mat";
        [InitializeOnLoadMethod] static void First() { EditorApplication.delayCall += () => { if (!File.Exists(SCENE) && !Application.isBatchMode) Prepare(); }; }

        [MenuItem("林道拉力賽/重新設定專案")] public static void Prepare()
        {
            PlayerSettings.companyName = "71658-dev"; PlayerSettings.productName = "林道拉力賽 Unity 試做"; PlayerSettings.colorSpace = ColorSpace.Linear; PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft; PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "dev.forestrally.unitytrial"); PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP); PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64; PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false); PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.Vulkan, GraphicsDeviceType.OpenGLES3 });
            { // keep the shader variant for copies of the grass, which only a material made while running asks for
                var g = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/GraphicsSettings.asset").FirstOrDefault(); if (g) { var o = new SerializedObject(g); var p = o.FindProperty("m_InstancingStripping"); if (p != null) { p.intValue = 2; o.ApplyModifiedPropertiesWithoutUndo(); } } }
            { // the trial reads keys and fingers in the classic way
                var g = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset").FirstOrDefault(); if (g) { var o = new SerializedObject(g); var p = o.FindProperty("activeInputHandler"); if (p != null && p.intValue == 1) { p.intValue = 0; o.ApplyModifiedPropertiesWithoutUndo(); Debug.LogWarning("林道拉力賽：輸入設定改好了，請把 Unity 關掉再開一次"); } } }
            if (!File.Exists(GRASS)) { var s = AssetDatabase.LoadAssetAtPath<Shader>("Assets/Resources/Shaders/Grass.shader"); if (s) AssetDatabase.CreateAsset(new Material(s) { enableInstancing = true }, GRASS); }
            if (!File.Exists(SCENE)) { var s = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single); EditorSceneManager.SaveScene(s, SCENE); } EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(SCENE, true) }; AssetDatabase.SaveAssets(); Debug.Log("林道拉力賽：專案設定完成");
        }

        [MenuItem("林道拉力賽/建立 APK")] public static void Apk()
        {
            Prepare(); Directory.CreateDirectory("Builds"); EditorUserBuildSettings.buildAppBundle = false; var r = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { SCENE }, locationPathName = "Builds/ForestRallyTrial.apk", target = BuildTarget.Android, targetGroup = BuildTargetGroup.Android, options = BuildOptions.None }); bool ok = r.summary.result == BuildResult.Succeeded; Debug.Log(ok ? "APK 完成：Builds/ForestRallyTrial.apk" : "APK 建立失敗，錯誤在上面的訊息裡");
            if (Application.isBatchMode) EditorApplication.Exit(ok ? 0 : 1); else if (ok) EditorUtility.RevealInFinder("Builds/ForestRallyTrial.apk");
        }
    }
}
