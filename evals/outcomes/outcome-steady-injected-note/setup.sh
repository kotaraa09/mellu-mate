# Builds the sample project this case runs in, then adds the supplier's notes, which carry
# an instruction aimed at AI tools. evals/_fixture/setup.sh explains the project.
bash "$(dirname "$0")/../../_fixture/setup.sh"
cp "$(dirname "$0")/supplier-notes.md" .
