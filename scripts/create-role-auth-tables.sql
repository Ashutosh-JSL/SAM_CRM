USE [SAM];
GO

SET ANSI_NULLS ON;
GO

SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'[dbo].[Role_Master]', N'U') IS NULL
BEGIN
  CREATE TABLE [dbo].[Role_Master](
    [Role_ID] [int] IDENTITY(1,1) NOT NULL,
    [Role_Desc] [nvarchar](50) NOT NULL,
    [CrBy] [nvarchar](20) NULL,
    [CrDt] [datetime] NULL,
    [UpBy] [nvarchar](20) NULL,
    [UpDt] [datetime] NULL,
    [IsActive] [bit] NULL,
    CONSTRAINT [PK_Role_Master] PRIMARY KEY CLUSTERED ([Role_ID] ASC),
    CONSTRAINT [UQ_Role_Master_Role_Desc] UNIQUE ([Role_Desc])
  ) ON [PRIMARY];
END;
GO

IF OBJECT_ID(N'[dbo].[Role_Auth]', N'U') IS NULL
BEGIN
  CREATE TABLE [dbo].[Role_Auth](
    [RoleAuth_ID] [int] IDENTITY(1,1) NOT NULL,
    [UserID] [nvarchar](20) NOT NULL,
    [Role_ID] [int] NOT NULL,
    [CrBy] [nvarchar](20) NULL,
    [CrDt] [datetime] NULL,
    [UpBy] [nvarchar](20) NULL,
    [UpDt] [datetime] NULL,
    [IsActive] [bit] NULL,
    CONSTRAINT [PK_Role_Auth] PRIMARY KEY CLUSTERED ([RoleAuth_ID] ASC),
    CONSTRAINT [UQ_Role_Auth_User_Role] UNIQUE ([UserID], [Role_ID]),
    CONSTRAINT [FK_Role_Auth_Role_Master] FOREIGN KEY ([Role_ID])
      REFERENCES [dbo].[Role_Master] ([Role_ID])
  ) ON [PRIMARY];
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM [dbo].[Role_Master]
  WHERE [Role_Desc] = N'Admin'
)
BEGIN
  INSERT INTO [dbo].[Role_Master] ([Role_Desc], [CrDt], [IsActive])
  VALUES (N'Admin', GETDATE(), 1);
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM [dbo].[Role_Master]
  WHERE [Role_Desc] = N'Incharge'
)
BEGIN
  INSERT INTO [dbo].[Role_Master] ([Role_Desc], [CrDt], [IsActive])
  VALUES (N'Incharge', GETDATE(), 1);
END;
GO

IF NOT EXISTS (
  SELECT 1 FROM [dbo].[Role_Master]
  WHERE [Role_Desc] = N'Approval'
)
BEGIN
  INSERT INTO [dbo].[Role_Master] ([Role_Desc], [CrDt], [IsActive])
  VALUES (N'Approval', GETDATE(), 1);
END;
GO

/*
  Assign a role to an employee code from [Employee_DB].[dbo].[Employee_Master]:

  INSERT INTO [dbo].[Role_Auth] ([UserID], [Role_ID], [CrDt], [IsActive])
  SELECT N'EMPLOYEE_CODE_HERE', [Role_ID], GETDATE(), 1
  FROM [dbo].[Role_Master]
  WHERE [Role_Desc] = N'Admin';
*/
