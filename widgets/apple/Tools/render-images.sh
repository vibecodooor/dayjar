#!/bin/zsh
# Draws the images of the README. Pass another folder and --checks for the hard cases.
set -eu
cd "${0:A:h}/.."
build=$(mktemp -d)
xcrun swiftc -swift-version 6 -parse-as-library Shared/*.swift Tools/RenderImages.swift -o "$build/render"
"$build/render" "${1:-images}" "${@:2}"
