// Recompiles the stylesheets when a stylesheet of GOUI changes. `sass --watch` only notices changes in ./style:
// @intermesh/goui in node_modules is a link to the goui workspace, which its watcher doesn't follow.
//
// Usage: node watch-goui-style.mjs <npm root>
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const npmRoot = process.argv[2];
if(!npmRoot) {
	console.error("Usage: node watch-goui-style.mjs <npm root>");
	process.exit(1);
}

const gouiStyle = fs.realpathSync(path.join(npmRoot, "@intermesh/goui/style"));

let timeout, running = false, again = false;

function compile() {
	if(running) {
		again = true;
		return;
	}
	running = true;
	// --update compiles only the stylesheets that use the changed file
	const sass = spawn("npx", ["sass", "--update", "--load-path=" + npmRoot, "./style:./dist"], {stdio: "inherit"});
	sass.on("close", () => {
		running = false;
		if(again) {
			again = false;
			compile();
		}
	});
}

fs.watch(gouiStyle, {recursive: true}, (event, filename) => {
	if(!filename || !filename.endsWith(".scss")) {
		return;
	}
	// an editor may write a file more than once
	clearTimeout(timeout);
	timeout = setTimeout(compile, 100);
});

console.log("Watching " + gouiStyle + " for changes.");
