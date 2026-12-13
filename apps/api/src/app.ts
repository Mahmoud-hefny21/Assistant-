import express from 'express'
import helmet from 'helmet'
import {randomUUID} from 'node:crypto'
export const app=express()
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],styleSrc:["'self'"],frameAncestors:["'none'"]}}}))
app.use('/api',(req,res,next)=>{res.set({'Cache-Control':'no-store','X-Request-ID':randomUUID()});next()})
app.get('/api/v1/live',(_req,res)=>res.json({alive:true}))
app.use('/api',(_req,res)=>res.status(404).json({error:'missing',requestId:res.get('X-Request-ID')}))
app.use(express.static('dist'))
