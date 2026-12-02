import os
import subprocess

Import("env")

build_dir = env.subst("$BUILD_DIR")
os.makedirs(build_dir, exist_ok=True)
subprocess.run(
    ["node", os.path.join(env.subst("$PROJECT_DIR"), "test", "generate-frames.mjs"),
     os.path.abspath(os.path.join(build_dir, "frames.h"))],
    check=True,
)
env.Append(CPPPATH=[os.path.abspath(build_dir)])
