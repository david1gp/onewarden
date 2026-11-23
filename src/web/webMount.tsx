import { createRouter } from "@solidjs/router"
import { render } from "@solidjs/web"
import { WebApp } from "./ui/WebApp.jsx"
import "./webStyles.css"

const Router = createRouter({ routes: [{ path: "/*", component: WebApp }] })

const root = document.getElementById("root")
if (!root) throw new Error("webMount could not find the #root element")

render(() => <Router />, root)
