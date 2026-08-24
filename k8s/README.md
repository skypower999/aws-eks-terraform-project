# Kubernetes manifests

Empty for now. We fill this in from **Phase 5**.

Planned layout:

```
k8s/
├── base/                    Plain YAML, written by hand first
│   ├── namespace.yaml
│   ├── backend-deployment.yaml
│   ├── backend-service.yaml
│   ├── backend-configmap.yaml
│   ├── frontend-deployment.yaml
│   ├── frontend-service.yaml
│   └── ingress.yaml
│
└── chart/                   The same thing as a Helm chart (Phase 8)
```

**Why write raw YAML before Helm?** Because Helm only generates YAML. If you do
not know what the output should look like, a broken template is impossible to
debug. Write it by hand once, feel the repetition, then templating makes sense
as a solution to a problem you actually had.
